import { pool } from "../db/pool.js";

// Retrieve the authenticated user's active cart.
export async function getCart(req, res) {
  try {
    // Resolve the application user from Firebase authentication.
    const userResult = await pool.query(
      `SELECT id
       FROM users
       WHERE firebase_uid = $1`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User profile not found. Sync your profile first.",
      });
    }

    const userId = userResult.rows[0].id;

    // Retrieve the active cart or create one if it does not exist.
    // The partial unique index prevents multiple active carts per user.
    const cartResult = await pool.query(
      `INSERT INTO carts (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) WHERE status = 'active'
       DO UPDATE SET updated_at = NOW()
       RETURNING id, status, created_at, updated_at`,
      [userId],
    );

    const cart = cartResult.rows[0];

    // Retrieve cart items and current product information.
    const itemsResult = await pool.query(
      `SELECT
         ci.id AS cart_item_id,
         ci.product_id,
         ci.quantity,
         ci.created_at,
         ci.updated_at,
         p.title,
         p.description,
         p.price_cents,
         p.condition,
         p.inventory_quantity,
         p.status AS product_status,
         s.store_name,
         (
           SELECT pi.image_url
           FROM product_images pi
           WHERE pi.product_id = p.id
             AND pi.is_primary = TRUE
           LIMIT 1
         ) AS primary_image_url,
         (p.price_cents * ci.quantity) AS line_total_cents
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       JOIN seller_profiles s ON s.id = p.seller_id
       WHERE ci.cart_id = $1
       ORDER BY ci.created_at ASC`,
      [cart.id],
    );

    const subtotalResult = await pool.query(
      `SELECT COALESCE(SUM(p.price_cents * ci.quantity), 0) AS subtotal_cents
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = $1`,
      [cart.id],
    );

    return res.status(200).json({
      success: true,
      cart: {
        ...cart,
        items: itemsResult.rows,
        item_count: itemsResult.rowCount,
        subtotal_cents: subtotalResult.rows[0].subtotal_cents,
      },
    });
  } catch (error) {
    console.error("Get cart failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve cart",
    });
  }
}

// Add a product to the authenticated user's active cart.
export async function addCartItem(req, res) {
  const { product_id, quantity = 1 } = req.body;

  // Validate product ID and quantity before querying the database.
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!product_id || !uuidRegex.test(product_id)) {
    return res.status(400).json({
      success: false,
      message: "A valid product_id is required",
    });
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({
      success: false,
      message: "Quantity must be a positive integer",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Resolve the application user from Firebase authentication.
    const userResult = await client.query(
      `SELECT id
       FROM users
       WHERE firebase_uid = $1`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User profile not found. Sync your profile first.",
      });
    }

    const userId = userResult.rows[0].id;

    // Lock the product row while checking and updating its cart quantity.
    const productResult = await client.query(
      `SELECT id, title, price_cents, inventory_quantity, status
       FROM products
       WHERE id = $1
       FOR UPDATE`,
      [product_id],
    );

    if (productResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const product = productResult.rows[0];

    if (product.status !== "active") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "This product is not currently available",
      });
    }

    // Retrieve or create the user's active cart.
    const cartResult = await client.query(
      `INSERT INTO carts (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) WHERE status = 'active'
       DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [userId],
    );

    const cartId = cartResult.rows[0].id;

    // Check whether this product is already in the cart.
    const existingItemResult = await client.query(
      `SELECT quantity
       FROM cart_items
       WHERE cart_id = $1 AND product_id = $2`,
      [cartId, product_id],
    );

    const existingQuantity =
      existingItemResult.rowCount > 0 ? existingItemResult.rows[0].quantity : 0;

    const newQuantity = existingQuantity + quantity;

    if (product.inventory_quantity <= 0) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "This product is out of stock",
      });
    }

    if (newQuantity > product.inventory_quantity) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "Requested quantity exceeds available inventory",
        available_quantity: product.inventory_quantity,
        current_cart_quantity: existingQuantity,
      });
    }

    // Insert the item or increase its existing quantity.
    const itemResult = await client.query(
      `INSERT INTO cart_items (cart_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, product_id)
       DO UPDATE SET
         quantity = EXCLUDED.quantity,
         updated_at = NOW()
       RETURNING id, cart_id, product_id, quantity, created_at, updated_at`,
      [cartId, product_id, newQuantity],
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Product added to cart",
      cart_item: {
        ...itemResult.rows[0],
        title: product.title,
        price_cents: product.price_cents,
        line_total_cents: product.price_cents * newQuantity,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Add cart item failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not add product to cart",
    });
  } finally {
    client.release();
  }
}

// Update the quantity of an existing item in the authenticated user's cart.
export async function updateCartItem(req, res) {
  const { productId } = req.params;
  const { quantity } = req.body;

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(productId)) {
    return res.status(400).json({
      success: false,
      message: "A valid product ID is required",
    });
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({
      success: false,
      message: "Quantity must be a positive integer",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const userResult = await client.query(
      `SELECT id FROM users WHERE firebase_uid = $1`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User profile not found. Sync your profile first.",
      });
    }

    const userId = userResult.rows[0].id;

    const cartResult = await client.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1 AND status = 'active'
       FOR UPDATE`,
      [userId],
    );

    if (cartResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Active cart not found",
      });
    }

    const cartId = cartResult.rows[0].id;

    const productResult = await client.query(
      `SELECT id, title, price_cents, inventory_quantity, status
       FROM products
       WHERE id = $1
       FOR UPDATE`,
      [productId],
    );

    if (productResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const product = productResult.rows[0];

    if (product.status !== "active") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "This product is not currently available",
      });
    }

    if (quantity > product.inventory_quantity) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "Requested quantity exceeds available inventory",
        available_quantity: product.inventory_quantity,
      });
    }

    const itemResult = await client.query(
      `UPDATE cart_items
       SET quantity = $1, updated_at = NOW()
       WHERE cart_id = $2 AND product_id = $3
       RETURNING id, cart_id, product_id, quantity, created_at, updated_at`,
      [quantity, cartId, productId],
    );

    if (itemResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Product is not in your cart",
      });
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Cart item quantity updated",
      cart_item: {
        ...itemResult.rows[0],
        title: product.title,
        price_cents: product.price_cents,
        line_total_cents: product.price_cents * quantity,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Update cart item failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not update cart item",
    });
  } finally {
    client.release();
  }
}

// Remove a product from the authenticated user's active cart.
export async function removeCartItem(req, res) {
  const { productId } = req.params;

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(productId)) {
    return res.status(400).json({
      success: false,
      message: "A valid product ID is required",
    });
  }

  try {
    const userResult = await pool.query(
      `SELECT id FROM users WHERE firebase_uid = $1`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User profile not found. Sync your profile first.",
      });
    }

    const userId = userResult.rows[0].id;

    const cartResult = await pool.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );

    if (cartResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Active cart not found",
      });
    }

    const itemResult = await pool.query(
      `DELETE FROM cart_items
       WHERE cart_id = $1 AND product_id = $2
       RETURNING id, product_id`,
      [cartResult.rows[0].id, productId],
    );

    if (itemResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product is not in your cart",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product removed from cart",
      removed_item: itemResult.rows[0],
    });
  } catch (error) {
    console.error("Remove cart item failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not remove product from cart",
    });
  }
}

export async function clearCart(req, res) {
  try {
    const userResult = await pool.query(
      `SELECT id FROM users WHERE firebase_uid = $1`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User profile not found. Sync your profile first.",
      });
    }

    const userId = userResult.rows[0].id;

    const cartResult = await pool.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );

    if (cartResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Active cart not found",
      });
    }

    await pool.query(`DELETE FROM cart_items WHERE cart_id = $1`, [
      cartResult.rows[0].id,
    ]);

    return res.status(200).json({
      success: true,
      message: "Cart cleared successfully",
    });
  } catch (error) {
    console.error("Clear cart failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not clear cart",
    });
  }
}
