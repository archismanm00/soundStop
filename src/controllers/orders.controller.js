import { pool } from "../db/pool.js";

const isValidUUID = (value) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );

async function getApplicationUserId(firebaseUid) {
  const result = await pool.query(
    "SELECT id FROM users WHERE firebase_uid = $1",
    [firebaseUid],
  );

  return result.rows[0]?.id ?? null;
}

function handleDatabaseError(error, res, operation) {
  console.error(`${operation} failed:`, error);

  return res.status(500).json({
    success: false,
    message: "Could not retrieve order information",
  });
}

// Shared order-item fields, including fulfillment information.
const buyerOrderItems = `
  json_build_object(
    'id', oi.id,
    'product_id', oi.product_id,
    'seller_id', oi.seller_id,
    'product_name', oi.product_name,
    'product_description', oi.product_description,
    'product_condition', oi.product_condition,
    'seller_store_name', oi.seller_store_name,
    'unit_price_cents', oi.unit_price_cents,
    'quantity', oi.quantity,
    'line_total_cents', oi.line_total_cents,
    'fulfillment_status', oi.fulfillment_status,
    'tracking_number', oi.tracking_number,
    'shipped_at', oi.shipped_at,
    'delivered_at', oi.delivered_at
  )
`;

const sellerOrderItems = `
  json_build_object(
    'id', oi.id,
    'product_id', oi.product_id,
    'product_name', oi.product_name,
    'product_condition', oi.product_condition,
    'unit_price_cents', oi.unit_price_cents,
    'quantity', oi.quantity,
    'line_total_cents', oi.line_total_cents,
    'fulfillment_status', oi.fulfillment_status,
    'tracking_number', oi.tracking_number,
    'shipped_at', oi.shipped_at,
    'delivered_at', oi.delivered_at
  )
`;

// GET /api/orders
// Returns the authenticated buyer's order history.
export async function getOrders(req, res) {
  try {
    const userId = await getApplicationUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const result = await pool.query(
      `SELECT
         o.*,
         COALESCE(
           json_agg(${buyerOrderItems})
             FILTER (WHERE oi.id IS NOT NULL),
           '[]'::json
         ) AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [userId],
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      orders: result.rows,
    });
  } catch (error) {
    return handleDatabaseError(error, res, "Get orders");
  }
}

// GET /api/orders/:id
// Returns one order belonging to the authenticated buyer.
export async function getOrder(req, res) {
  const { id } = req.params;

  if (!isValidUUID(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  try {
    const userId = await getApplicationUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const result = await pool.query(
      `SELECT
         o.*,
         COALESCE(
           json_agg(${buyerOrderItems})
             FILTER (WHERE oi.id IS NOT NULL),
           '[]'::json
         ) AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = $1 AND o.user_id = $2
       GROUP BY o.id`,
      [id, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    return res.status(200).json({
      success: true,
      order: result.rows[0],
    });
  } catch (error) {
    return handleDatabaseError(error, res, "Get order");
  }
}

// GET /api/orders/seller
// Returns orders containing products belonging to the authenticated seller.
// Only that seller's order items are included.
export async function getSellerOrders(req, res) {
  try {
    const sellerResult = await pool.query(
      `SELECT sp.id
       FROM seller_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE u.firebase_uid = $1
         AND sp.is_active = TRUE`,
      [req.user.uid],
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: "An active seller profile is required",
      });
    }

    const sellerId = sellerResult.rows[0].id;

    const result = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.subtotal_cents,
         o.shipping_cents,
         o.tax_cents,
         o.discount_cents,
         o.total_cents,
         o.currency,
         o.shipping_recipient_name,
         o.shipping_phone_number,
         o.shipping_address_line1,
         o.shipping_address_line2,
         o.shipping_city,
         o.shipping_state_region,
         o.shipping_postal_code,
         o.shipping_country_code,
         o.created_at,
         o.updated_at,

         COALESCE(
           (
             SELECT p.status
             FROM payments p
             WHERE p.order_id = o.id
             ORDER BY p.created_at DESC
             LIMIT 1
           ),
           'pending'
         ) AS payment_status,

         COALESCE(
           json_agg(${sellerOrderItems})
             FILTER (WHERE oi.id IS NOT NULL),
           '[]'::json
         ) AS items

       FROM orders o
       INNER JOIN order_items oi ON oi.order_id = o.id
       WHERE oi.seller_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [sellerId],
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      orders: result.rows,
    });
  } catch (error) {
    return handleDatabaseError(error, res, "Get seller orders");
  }
}
