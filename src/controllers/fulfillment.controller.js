import { randomBytes } from "node:crypto";
import { pool } from "../db/pool.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function shipSellerOrderItem(req, res) {
  const { itemId } = req.params;

  if (!UUID_REGEX.test(itemId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid order item ID",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Resolve the authenticated user's active seller profile.
    const sellerResult = await client.query(
      `SELECT sp.id
       FROM seller_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE u.firebase_uid = $1
         AND sp.is_active = TRUE`,
      [req.user.uid],
    );

    if (!sellerResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        success: false,
        message: "An active seller account is required",
      });
    }

    const sellerId = sellerResult.rows[0].id;

    // Lock the item to prevent simultaneous fulfillment updates.
    const itemResult = await client.query(
      `SELECT
         oi.id,
         oi.fulfillment_status,
         oi.tracking_number,
         o.id AS order_id,
         o.status AS order_status,
         p.status AS payment_status
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN payments p ON p.order_id = o.id
       WHERE oi.id = $1
         AND oi.seller_id = $2
       FOR UPDATE OF oi`,
      [itemId, sellerId],
    );

    if (!itemResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Order item not found for this seller",
      });
    }

    const item = itemResult.rows[0];

    if (item.payment_status !== "succeeded") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "This order cannot be shipped until payment succeeds",
      });
    }

    // Repeated requests must never generate a new tracking ID.
    if (item.fulfillment_status === "shipped") {
      await client.query("COMMIT");
      return res.json({
        success: true,
        message: "This item has already been shipped",
        data: {
          itemId: item.id,
          fulfillmentStatus: "shipped",
          trackingNumber: item.tracking_number,
        },
      });
    }

    if (item.fulfillment_status === "delivered") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "This item has already been delivered",
      });
    }

    if (!["unfulfilled", "processing"].includes(item.fulfillment_status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "This item cannot be shipped in its current state",
      });
    }

    // Generate a random tracking reference for this shipment.
    const trackingNumber = `SS-TRACK-${randomBytes(8).toString("hex").toUpperCase()}`;

    const updateResult = await client.query(
      `UPDATE order_items
       SET fulfillment_status = 'shipped',
           tracking_number = $1,
           shipped_at = NOW()
       WHERE id = $2
       RETURNING id, fulfillment_status, tracking_number, shipped_at`,
      [trackingNumber, itemId],
    );

    await client.query("COMMIT");

    return res.json({
      success: true,
      message: "Order item marked as shipped",
      data: {
        itemId: updateResult.rows[0].id,
        fulfillmentStatus: updateResult.rows[0].fulfillment_status,
        trackingNumber: updateResult.rows[0].tracking_number,
        shippedAt: updateResult.rows[0].shipped_at,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Ship order item failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not mark order item as shipped",
    });
  } finally {
    client.release();
  }
}
