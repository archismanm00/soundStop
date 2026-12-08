import { pool } from "../db/pool.js";

const conditions = ["new", "like_new", "very_good", "good", "acceptable"];

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Create a product
/*
export async function createProduct(req, res) {
  const {
    seller_id,
    title,
    description,
    price_cents,
    condition,
    inventory_quantity = 1,
    brand,
    release_year,
  } = req.body;

  if (
    !uuidRegex.test(seller_id || "") ||
    typeof title !== "string" ||
    !title.trim() ||
    !Number.isInteger(price_cents) ||
    price_cents < 0 ||
    !conditions.includes(condition) ||
    !Number.isInteger(inventory_quantity) ||
    inventory_quantity < 0 ||
    (release_year != null &&
      (!Number.isInteger(release_year) ||
        release_year < 1000 ||
        release_year > 9999))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid product information",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO products (
        seller_id,
        title,
        description,
        price_cents,
        condition,
        inventory_quantity,
        brand,
        release_year,
        status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
      RETURNING *`,
      [
        seller_id,
        title.trim(),
        description || null,
        price_cents,
        condition,
        inventory_quantity,
        brand || null,
        release_year || null,
      ],
    );

    return res.status(201).json({
      success: true,
      product: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(404).json({
        success: false,
        message: "Seller not found",
      });
    }

    console.error("Create product failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not create product",
    });
  }
}*/

// Create a product
export async function createProduct(req, res) {
  const {
    title,
    description,
    price_cents,
    condition,
    inventory_quantity = 1,
    brand,
    release_year,
  } = req.body;

  if (
    typeof title !== "string" ||
    !title.trim() ||
    !Number.isInteger(price_cents) ||
    price_cents < 0 ||
    !conditions.includes(condition) ||
    !Number.isInteger(inventory_quantity) ||
    inventory_quantity < 0 ||
    (release_year != null &&
      (!Number.isInteger(release_year) ||
        release_year < 1000 ||
        release_year > 9999))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid product information",
    });
  }

  try {
    // Find the active seller profile belonging to the authenticated user.
    const sellerResult = await pool.query(
      `SELECT sp.id
       FROM seller_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE u.firebase_uid = $1
       AND sp.is_active = TRUE`,
      [req.user.uid],
    );

    if (sellerResult.rowCount === 0) {
      return res.status(403).json({
        success: false,
        message: "Create an active seller profile before listing products",
      });
    }

    const sellerId = sellerResult.rows[0].id;

    const result = await pool.query(
      `INSERT INTO products (
        seller_id,
        title,
        description,
        price_cents,
        condition,
        inventory_quantity,
        brand,
        release_year,
        status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
      RETURNING *`,
      [
        sellerId,
        title.trim(),
        description || null,
        price_cents,
        condition,
        inventory_quantity,
        brand || null,
        release_year || null,
      ],
    );

    return res.status(201).json({
      success: true,
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Create product failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not create product",
    });
  }
}

// Retrieve a single product
export async function getProduct(req, res) {
  const { id } = req.params;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  try {
    const result = await pool.query(
      `SELECT
        p.*,
        s.store_name,
        (
          SELECT image_url
          FROM product_images
          WHERE product_id = p.id AND is_primary = TRUE
          LIMIT 1
        ) AS primary_image_url
      FROM products p
      JOIN seller_profiles s ON p.seller_id = s.id
      WHERE p.id = $1 AND p.status = 'active'`,
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      success: true,
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Get product failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve product",
    });
  }
}

// Browse active products
export async function getProducts(req, res) {
  const {
    q = "",
    condition = "",
    category_id = "",
    min_price_cents = "",
    max_price_cents = "",
    limit: limitInput = "20",
    offset: offsetInput = "0",
  } = req.query;
  const integerInput = (value) =>
    typeof value === "string" &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value));

  if (
    typeof q !== "string" ||
    q.length > 200 ||
    typeof condition !== "string" ||
    (condition && !conditions.includes(condition)) ||
    typeof category_id !== "string" ||
    (category_id && !uuidRegex.test(category_id)) ||
    !integerInput(limitInput) ||
    Number(limitInput) < 1 ||
    Number(limitInput) > 50 ||
    !integerInput(offsetInput) ||
    (min_price_cents !== "" && !integerInput(min_price_cents)) ||
    (max_price_cents !== "" && !integerInput(max_price_cents)) ||
    (min_price_cents !== "" &&
      max_price_cents !== "" &&
      Number(min_price_cents) > Number(max_price_cents))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid search, filter, or pagination parameters",
    });
  }

  const limit = Number(limitInput);
  const offset = Number(offsetInput);

  try {
    const result = await pool.query(
      `SELECT
        p.id,
        p.seller_id,
        p.title,
        p.description,
        p.price_cents,
        p.condition,
        p.inventory_quantity,
        p.brand,
        p.release_year,
        p.created_at,
        s.store_name,
        (
          SELECT image_url
          FROM product_images
          WHERE product_id = p.id AND is_primary = TRUE
          LIMIT 1
        ) AS primary_image_url
      FROM products p
      JOIN seller_profiles s ON p.seller_id = s.id
      WHERE p.status = 'active'
        AND p.admin_hidden = FALSE
        AND p.inventory_quantity > 0
        AND ($3 = '' OR strpos(lower(p.title), lower($3)) > 0
          OR strpos(lower(COALESCE(p.description, '')), lower($3)) > 0
          OR strpos(lower(s.store_name), lower($3)) > 0)
        AND ($4 = '' OR p.condition::text = $4)
        AND ($5::bigint IS NULL OR p.price_cents >= $5)
        AND ($6::bigint IS NULL OR p.price_cents <= $6)
        AND ($7::uuid IS NULL OR EXISTS (
          SELECT 1 FROM product_categories pc
          JOIN categories c ON c.id = pc.category_id
          WHERE pc.product_id = p.id AND c.id = $7 AND c.is_active = TRUE
        ))
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT $1 OFFSET $2`,
      [
        limit,
        offset,
        q.trim(),
        condition,
        min_price_cents === "" ? null : Number(min_price_cents),
        max_price_cents === "" ? null : Number(max_price_cents),
        category_id || null,
      ],
    );

    return res.status(200).json({
      success: true,
      count: result.rowCount,
      products: result.rows,
    });
  } catch (error) {
    console.error("Browse products failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve products",
    });
  }
}

// Assign categories to a product
export async function addProductCategories(req, res) {
  const { id } = req.params;
  const { category_ids } = req.body;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  if (
    !Array.isArray(category_ids) ||
    category_ids.length === 0 ||
    !category_ids.every(
      (categoryId) =>
        typeof categoryId === "string" && uuidRegex.test(categoryId),
    )
  ) {
    return res.status(400).json({
      success: false,
      message: "category_ids must be a non-empty array of valid UUIDs",
    });
  }

  const uniqueCategoryIds = [...new Set(category_ids)];

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    // Check whether the product exists.
    const product = await client.query(
      "SELECT id, seller_id FROM products WHERE id = $1",
      [id],
    );

    if (product.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    //console.log("Category assignment Firebase UID:", req.user.uid);
    // Verify that the authenticated user owns this product.
    const ownership = await client.query(
      `SELECT p.id
      FROM products p
      JOIN seller_profiles sp ON sp.id = p.seller_id
      JOIN users u ON u.id = sp.user_id
      WHERE p.id = $1
      AND u.firebase_uid = $2`,
      [id, req.user.uid],
    );
    //console.log("Ownership matches:", ownership.rowCount);

    if (ownership.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify this product",
      });
    }

    const categories = await client.query(
      `SELECT id
       FROM categories
       WHERE id = ANY($1::uuid[])
       AND is_active = TRUE`,
      [uniqueCategoryIds],
    );

    if (categories.rowCount !== uniqueCategoryIds.length) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "One or more categories were not found or are inactive",
      });
    }

    const result = await client.query(
      `INSERT INTO product_categories (product_id, category_id)
       SELECT $1, category_id
       FROM UNNEST($2::uuid[]) AS input(category_id)
       ON CONFLICT (product_id, category_id) DO NOTHING
       RETURNING category_id`,
      [id, uniqueCategoryIds],
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Product categories updated",
      added_count: result.rowCount,
      category_ids: result.rows.map((row) => row.category_id),
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("Add product categories failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not assign categories to product",
    });
  } finally {
    client?.release();
  }
}

// Retrieve categories assigned to a product
export async function getProductCategories(req, res) {
  const { id } = req.params;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  try {
    const product = await pool.query("SELECT id FROM products WHERE id = $1", [
      id,
    ]);

    if (product.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const result = await pool.query(
      `SELECT
        c.id,
        c.name,
        c.slug,
        c.description,
        c.parent_id
       FROM product_categories pc
       JOIN categories c ON c.id = pc.category_id
       WHERE pc.product_id = $1
       AND c.is_active = TRUE
       ORDER BY c.name ASC`,
      [id],
    );

    return res.status(200).json({
      success: true,
      count: result.rowCount,
      categories: result.rows,
    });
  } catch (error) {
    console.error("Get product categories failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve product categories",
    });
  }
}

async function getAuthenticatedSellerId(firebaseUid) {
  const result = await pool.query(
    `SELECT sp.id
     FROM seller_profiles sp
     JOIN users u ON u.id = sp.user_id
     WHERE u.firebase_uid = $1
       AND sp.is_active = TRUE`,
    [firebaseUid],
  );

  return result.rows[0]?.id ?? null;
}

// GET /api/products/mine
export async function getMyProducts(req, res) {
  try {
    const sellerId = await getAuthenticatedSellerId(req.user.uid);

    if (!sellerId) {
      return res.status(403).json({
        success: false,
        message: "An active seller profile is required",
      });
    }

    const result = await pool.query(
      `SELECT
         p.*,
         (
           SELECT pi.image_url
           FROM product_images pi
           WHERE pi.product_id = p.id
             AND pi.is_primary = TRUE
           LIMIT 1
         ) AS primary_image_url,
         COALESCE(
           (
             SELECT json_agg(
               json_build_object(
                 'id', pi.id,
                 'image_url', pi.image_url,
                 'display_order', pi.display_order,
                 'is_primary', pi.is_primary
               )
               ORDER BY pi.display_order, pi.created_at
             )
             FROM product_images pi
             WHERE pi.product_id = p.id
           ),
           '[]'::json
         ) AS images
       FROM products p
       WHERE p.seller_id = $1
       ORDER BY p.created_at DESC`,
      [sellerId],
    );

    return res.status(200).json({
      success: true,
      count: result.rowCount,
      products: result.rows,
    });
  } catch (error) {
    console.error("Get seller products failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve your listings",
    });
  }
}

// PATCH /api/products/:id
export async function updateMyProduct(req, res) {
  const { id } = req.params;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  const allowedFields = {
    title: (value) =>
      typeof value === "string" &&
      value.trim().length > 0 &&
      value.trim().length <= 200,
    description: (value) => value === null || typeof value === "string",
    price_cents: (value) => Number.isSafeInteger(value) && value >= 0,
    condition: (value) => conditions.includes(value),
    inventory_quantity: (value) => Number.isInteger(value) && value >= 0,
    brand: (value) =>
      value === null || (typeof value === "string" && value.length <= 150),
    release_year: (value) =>
      value === null ||
      (Number.isInteger(value) && value >= 1000 && value <= 9999),
    status: (value) => ["draft", "active", "inactive"].includes(value),
  };

  const updates = [];
  const values = [];

  for (const [field, value] of Object.entries(req.body ?? {})) {
    if (!Object.hasOwn(allowedFields, field)) {
      return res.status(400).json({
        success: false,
        message: `Field '${field}' cannot be updated`,
      });
    }

    if (!allowedFields[field](value)) {
      return res.status(400).json({
        success: false,
        message: `Invalid value for '${field}'`,
      });
    }

    values.push(field === "title" ? value.trim() : value);
    updates.push(`${field} = $${values.length}`);
  }

  if (updates.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Provide at least one field to update",
    });
  }

  try {
    const sellerId = await getAuthenticatedSellerId(req.user.uid);

    if (!sellerId) {
      return res.status(403).json({
        success: false,
        message: "An active seller profile is required",
      });
    }

    values.push(id, sellerId);

    const result = await pool.query(
      `UPDATE products
       SET ${updates.join(", ")},
           updated_at = NOW()
       WHERE id = $${values.length - 1}
         AND seller_id = $${values.length}
         AND status <> 'sold'
       RETURNING *`,
      values,
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Listing not found or cannot be edited",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Listing updated successfully",
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Update seller product failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not update listing",
    });
  }
}

// DELETE /api/products/:id
// Soft deletion: preserve products, images, and historical references.
export async function deactivateMyProduct(req, res) {
  const { id } = req.params;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  try {
    const sellerId = await getAuthenticatedSellerId(req.user.uid);

    if (!sellerId) {
      return res.status(403).json({
        success: false,
        message: "An active seller profile is required",
      });
    }

    const result = await pool.query(
      `UPDATE products
       SET status = 'inactive',
           updated_at = NOW()
       WHERE id = $1
         AND seller_id = $2
         AND status <> 'sold'
       RETURNING id, title, status`,
      [id, sellerId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Listing not found or cannot be deactivated",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Listing deactivated successfully",
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Deactivate seller product failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not deactivate listing",
    });
  }
}
