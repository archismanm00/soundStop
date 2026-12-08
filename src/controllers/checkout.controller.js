import { pool } from "../db/pool.js";
import { getStripeClient, getStripeWebhookSecret } from "../config/stripe.js";
import { createHash } from "node:crypto";

const RESERVATION_MINUTES = 60;

const isUUID = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );

const isIdempotencyKey = (value) =>
  typeof value === "string" &&
  value.length >= 8 &&
  value.length <= 255 &&
  /^[\w.:-]+$/.test(value);

function checkoutConfig() {
  const shipping = Number(process.env.CHECKOUT_SHIPPING_CENTS ?? 0);
  const taxRate = Number(process.env.CHECKOUT_TAX_RATE_BPS ?? 0);
  const frontendUrl = (
    process.env.FRONTEND_URL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");

  if (
    !Number.isSafeInteger(shipping) ||
    shipping < 0 ||
    !Number.isSafeInteger(taxRate) ||
    taxRate < 0 ||
    taxRate > 10000
  ) {
    throw new Error("Invalid checkout configuration");
  }

  return { shipping, taxRate, frontendUrl };
}

async function getUserId(firebaseUid) {
  const result = await pool.query(
    "SELECT id FROM users WHERE firebase_uid = $1",
    [firebaseUid],
  );

  return result.rows[0]?.id ?? null;
}

async function getAddress(client, userId, addressId) {
  const result = await client.query(
    `SELECT id, recipient_name, phone_number, address_line1,
            address_line2, city, state_region, postal_code, country_code
     FROM addresses
     WHERE id = $1 AND user_id = $2`,
    [addressId, userId],
  );

  return result.rows[0] ?? null;
}

async function getCartItems(client, userId, lock = false) {
  const cartResult = await client.query(
    `SELECT id
     FROM carts
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1
     ${lock ? "FOR UPDATE" : ""}`,
    [userId],
  );

  const cart = cartResult.rows[0];

  if (!cart) {
    return { cart: null, items: [] };
  }

  const itemsResult = await client.query(
    `SELECT
       ci.id AS cart_item_id,
       ci.product_id,
       ci.quantity,
       p.title,
       p.description,
       p.price_cents,
       p.condition,
       p.inventory_quantity,
       p.status AS product_status,
       p.seller_id,
       sp.store_name
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     JOIN seller_profiles sp ON sp.id = p.seller_id
     WHERE ci.cart_id = $1
     ORDER BY p.id
     ${lock ? "FOR UPDATE OF ci, p" : ""}`,
    [cart.id],
  );

  return { cart, items: itemsResult.rows };
}

function calculateSubtotal(items) {
  if (!items.length) {
    throw new Error("Your cart is empty");
  }

  let subtotal = 0;

  for (const item of items) {
    const price = Number(item.price_cents);
    const quantity = Number(item.quantity);
    const inventory = Number(item.inventory_quantity);

    if (
      !Number.isSafeInteger(price) ||
      price < 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      throw new Error("Invalid product price or quantity");
    }

    if (item.product_status !== "active") {
      throw new Error(`"${item.title}" is no longer available`);
    }

    if (inventory < quantity) {
      throw new Error(`Insufficient inventory for "${item.title}"`);
    }

    const lineTotal = price * quantity;

    if (!Number.isSafeInteger(lineTotal)) {
      throw new Error("Product amount exceeds the supported limit");
    }

    subtotal += lineTotal;
  }

  if (!Number.isSafeInteger(subtotal)) {
    throw new Error("Order subtotal exceeds the supported limit");
  }

  return subtotal;
}

function calculateTotals(subtotal) {
  const { shipping, taxRate } = checkoutConfig();
  const tax = Math.round((subtotal * taxRate) / 10000);
  const total = subtotal + shipping + tax;

  if (!Number.isSafeInteger(total) || total <= 0) {
    throw new Error("Invalid checkout total");
  }

  return {
    subtotal,
    shipping,
    tax,
    discount: 0,
    total,
  };
}

function makeStripeIdempotencyKey(userId, key) {
  const hash = createHash("sha256").update(`${userId}:${key}`).digest("hex");

  return `soundstop-${hash}`;
}

function errorResponse(res, error) {
  const message = error.message || "Checkout failed";

  let status = 400;

  if (
    message.includes("Insufficient inventory") ||
    message.includes("no longer available")
  ) {
    status = 409;
  }

  if (
    message.includes("Stripe") ||
    message.includes("stripe") ||
    message.includes("Payment provider")
  ) {
    status = 502;
  }

  console.error("Checkout error:", message);

  return res.status(status).json({
    success: false,
    message,
  });
}

// Release a reservation inside an existing database transaction.
async function releaseReservationInTransaction(client, orderId) {
  const result = await client.query(
    `SELECT id, cart_id, inventory_reserved
     FROM orders
     WHERE id = $1
     FOR UPDATE`,
    [orderId],
  );

  const order = result.rows[0];

  if (!order || !order.inventory_reserved) {
    return;
  }

  await client.query(
    `UPDATE products p
     SET inventory_quantity = p.inventory_quantity + oi.quantity
     FROM order_items oi
     WHERE oi.order_id = $1
       AND oi.product_id = p.id`,
    [orderId],
  );

  await client.query(
    `UPDATE orders
     SET status = 'cancelled',
         inventory_reserved = FALSE,
         reservation_expires_at = NULL
     WHERE id = $1 AND status = 'pending'`,
    [orderId],
  );

  await client.query(
    `UPDATE payments
     SET status = 'cancelled'
     WHERE order_id = $1 AND status <> 'succeeded'`,
    [orderId],
  );
}

async function createPendingOrder(userId, addressId, idempotencyKey) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serialize checkout attempts for the same buyer.
    const userResult = await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );

    if (!userResult.rows.length) {
      throw new Error("User profile not found");
    }

    // Clean up expired reservations belonging to this buyer.
    const expired = await client.query(
      `SELECT id
       FROM orders
       WHERE user_id = $1
         AND status = 'pending'
         AND inventory_reserved = TRUE
         AND reservation_expires_at <= NOW()
       FOR UPDATE`,
      [userId],
    );

    for (const row of expired.rows) {
      await releaseReservationInTransaction(client, row.id);
    }

    // Return an existing order for a repeated request.
    const existingResult = await client.query(
      `SELECT o.id, o.status, o.total_cents, o.currency,
              o.reservation_expires_at,
              p.stripe_checkout_session_id
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.user_id = $1
         AND o.checkout_idempotency_key = $2`,
      [userId, idempotencyKey],
    );

    if (existingResult.rows.length) {
      await client.query("COMMIT");
      return { existing: existingResult.rows[0] };
    }

    const address = await getAddress(client, userId, addressId);

    if (!address) {
      throw new Error("Shipping address not found");
    }

    const { cart, items } = await getCartItems(client, userId, true);

    if (!cart || !items.length) {
      throw new Error("Your cart is empty");
    }

    const subtotal = calculateSubtotal(items);
    const totals = calculateTotals(subtotal);

    const expiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60 * 1000);

    // Reserve stock atomically.
    for (const item of items) {
      const updated = await client.query(
        `UPDATE products
         SET inventory_quantity = inventory_quantity - $1
         WHERE id = $2
           AND status = 'active'
           AND inventory_quantity >= $1
         RETURNING id`,
        [item.quantity, item.product_id],
      );

      if (!updated.rowCount) {
        throw new Error(`Insufficient inventory for "${item.title}"`);
      }
    }

    const orderResult = await client.query(
      `INSERT INTO orders (
         user_id,
         shipping_address_id,
         status,
         subtotal_cents,
         shipping_cents,
         tax_cents,
         discount_cents,
         total_cents,
         currency,
         shipping_recipient_name,
         shipping_phone_number,
         shipping_address_line1,
         shipping_address_line2,
         shipping_city,
         shipping_state_region,
         shipping_postal_code,
         shipping_country_code,
         cart_id,
         checkout_idempotency_key,
         reservation_expires_at,
         inventory_reserved
       )
       VALUES (
         $1, $2, 'pending',
         $3, $4, $5, $6, $7, 'usd',
         $8, $9, $10, $11, $12, $13, $14, $15,
         $16, $17, $18, TRUE
       )
       RETURNING id`,
      [
        userId,
        address.id,
        totals.subtotal,
        totals.shipping,
        totals.tax,
        totals.discount,
        totals.total,
        address.recipient_name,
        address.phone_number,
        address.address_line1,
        address.address_line2,
        address.city,
        address.state_region,
        address.postal_code,
        address.country_code,
        cart.id,
        idempotencyKey,
        expiresAt,
      ],
    );

    const orderId = orderResult.rows[0].id;

    for (const item of items) {
      const unitPrice = Number(item.price_cents);
      const quantity = Number(item.quantity);

      await client.query(
        `INSERT INTO order_items (
           order_id,
           product_id,
           seller_id,
           product_name,
           product_description,
           product_condition,
           seller_store_name,
           unit_price_cents,
           quantity,
           line_total_cents
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          orderId,
          item.product_id,
          item.seller_id,
          item.title,
          item.description,
          item.condition,
          item.store_name,
          unitPrice,
          quantity,
          unitPrice * quantity,
        ],
      );
    }

    await client.query(
      `INSERT INTO payments (order_id, status, amount_cents, currency)
       VALUES ($1, 'pending', $2, 'usd')`,
      [orderId, totals.total],
    );

    await client.query("COMMIT");

    return {
      order: {
        id: orderId,
        total_cents: totals.total,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function createStripeSession(orderId, userId, idempotencyKey) {
  const result = await pool.query(
    `SELECT
       o.id,
       o.total_cents,
       o.currency,
       o.shipping_cents,
       o.tax_cents,
       o.reservation_expires_at,
       oi.product_name,
       oi.product_description,
       oi.unit_price_cents,
       oi.quantity
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1
     ORDER BY oi.id`,
    [orderId],
  );

  if (!result.rows.length) {
    throw new Error("Order items not found");
  }

  const order = result.rows[0];
  const { frontendUrl } = checkoutConfig();

  const stripe = getStripeClient();

  const lineItems = result.rows.map((item) => ({
    quantity: Number(item.quantity),
    price_data: {
      currency: "usd",
      unit_amount: Number(item.unit_price_cents),
      product_data: {
        name: item.product_name,
        ...(item.product_description
          ? { description: item.product_description.slice(0, 500) }
          : {}),
      },
    },
  }));

  // Add shipping as a separate Stripe line item.
  if (Number(order.shipping_cents) > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: Number(order.shipping_cents),
        product_data: { name: "Shipping" },
      },
    });
  }

  // Add calculated tax as a separate Stripe line item.
  if (Number(order.tax_cents) > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: Number(order.tax_cents),
        product_data: { name: "Tax" },
      },
    });
  }

  // Independently verify that Stripe will charge the exact database total.
  const stripeTotal = lineItems.reduce(
    (sum, item) => sum + item.price_data.unit_amount * item.quantity,
    0,
  );

  if (stripeTotal !== Number(order.total_cents)) {
    throw new Error("Stripe amount does not match the order total");
  }

  const expiresAt = Math.floor(
    new Date(order.reservation_expires_at).getTime() / 1000,
  );

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      allowed_payment_method_types: ["card"],
      client_reference_id: orderId,
      metadata: {
        orderId,
        userId,
      },
      payment_intent_data: {
        metadata: {
          orderId,
          userId,
        },
      },
      line_items: lineItems,
      success_url: `${frontendUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId}`,
      cancel_url: `${frontendUrl}/checkout/cancelled?order_id=${orderId}`,
      expires_at: expiresAt,
    },
    {
      idempotencyKey: makeStripeIdempotencyKey(userId, idempotencyKey),
    },
  );

  return session;
}

// POST /api/checkout/preview
export async function previewCheckout(req, res) {
  try {
    const userId = await getUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const { shippingAddressId } = req.body ?? {};

    if (!isUUID(shippingAddressId)) {
      return res.status(400).json({
        success: false,
        message: "A valid shippingAddressId is required",
      });
    }

    const address = await getAddress(pool, userId, shippingAddressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Shipping address not found",
      });
    }

    const { items } = await getCartItems(pool, userId);
    const subtotal = calculateSubtotal(items);
    const totals = calculateTotals(subtotal);

    return res.json({
      success: true,
      data: {
        itemCount: items.reduce((sum, item) => sum + Number(item.quantity), 0),
        items: items.map((item) => ({
          productId: item.product_id,
          title: item.title,
          quantity: Number(item.quantity),
          unitPriceCents: Number(item.price_cents),
          lineTotalCents: Number(item.price_cents) * Number(item.quantity),
        })),
        totals: {
          subtotalCents: totals.subtotal,
          shippingCents: totals.shipping,
          taxCents: totals.tax,
          discountCents: totals.discount,
          totalCents: totals.total,
          currency: "usd",
        },
        shippingAddress: address,
      },
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}

// POST /api/checkout/session
export async function createCheckoutSession(req, res) {
  try {
    const userId = await getUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const { shippingAddressId } = req.body ?? {};
    const idempotencyKey = req.get("Idempotency-Key");

    if (!isUUID(shippingAddressId)) {
      return res.status(400).json({
        success: false,
        message: "A valid shippingAddressId is required",
      });
    }

    if (!isIdempotencyKey(idempotencyKey)) {
      return res.status(400).json({
        success: false,
        message: "A valid Idempotency-Key header is required",
      });
    }

    const result = await createPendingOrder(
      userId,
      shippingAddressId,
      idempotencyKey,
    );

    let orderId;

    if (result.existing) {
      const existing = result.existing;
      orderId = existing.id;

      if (existing.status !== "pending") {
        return res.status(409).json({
          success: false,
          message: "This checkout has already been completed or cancelled",
          data: {
            orderId,
            status: existing.status,
          },
        });
      }

      if (
        existing.reservation_expires_at &&
        new Date(existing.reservation_expires_at) <= new Date()
      ) {
        return res.status(409).json({
          success: false,
          message:
            "This checkout reservation has expired. Start a new checkout.",
        });
      }

      if (existing.stripe_checkout_session_id) {
        const stripe = getStripeClient();

        const session = await stripe.checkout.sessions.retrieve(
          existing.stripe_checkout_session_id,
        );

        if (session.status === "open") {
          return res.json({
            success: true,
            data: {
              orderId,
              checkoutSessionId: session.id,
              checkoutUrl: session.url,
              status: "pending",
            },
          });
        }

        if (session.status === "complete") {
          return res.json({
            success: true,
            data: {
              orderId,
              status: "pending",
              message: "Payment is being verified",
            },
          });
        }

        return res.status(409).json({
          success: false,
          message: "Checkout session has expired. Start a new checkout.",
        });
      }
    } else {
      orderId = result.order.id;
    }

    // If Stripe fails temporarily, leave the reservation intact.
    // Retrying with the same Idempotency-Key safely reuses the order/session.
    const session = await createStripeSession(orderId, userId, idempotencyKey);

    await pool.query(
      `UPDATE payments
       SET stripe_checkout_session_id = $1,
           stripe_payment_intent_id = $2,
           status = 'processing'
       WHERE order_id = $3`,
      [
        session.id,
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : null,
        orderId,
      ],
    );

    return res.status(201).json({
      success: true,
      data: {
        orderId,
        checkoutSessionId: session.id,
        checkoutUrl: session.url,
        expiresAt: session.expires_at,
      },
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}

// GET /api/checkout/:id
export async function getCheckoutStatus(req, res) {
  try {
    if (!isUUID(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid checkout ID",
      });
    }

    const userId = await getUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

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
         o.created_at,
         p.status AS payment_status
       FROM orders o
       JOIN payments p ON p.order_id = o.id
       WHERE o.id = $1 AND o.user_id = $2`,
      [req.params.id, userId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Checkout not found",
      });
    }

    return res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}

// Stripe calls this endpoint. It is authenticated using the webhook signature.
export async function handleStripeWebhook(req, res) {
  const stripe = getStripeClient();
  const signature = req.headers["stripe-signature"];

  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      getStripeWebhookSecret(),
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed");
    return res.status(400).send("Invalid webhook signature");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO stripe_webhook_events (
         stripe_event_id,
         event_type,
         processed_at
       )
       VALUES ($1, $2, NOW())
       ON CONFLICT (stripe_event_id) DO NOTHING
       RETURNING id`,
      [event.id, event.type],
    );

    // Already processed: acknowledge without doing the operation again.
    if (!inserted.rowCount) {
      await client.query("COMMIT");
      return res.json({ received: true, duplicate: true });
    }

    const session = event.data.object;

    if (event.type === "checkout.session.expired") {
      const orderId = session.metadata?.orderId || session.client_reference_id;

      if (orderId && isUUID(orderId)) {
        await releaseReservationInTransaction(client, orderId);
      }
    }

    if (
      event.type === "checkout.session.completed" &&
      session.payment_status === "paid"
    ) {
      const orderId = session.metadata?.orderId || session.client_reference_id;

      if (!orderId || !isUUID(orderId)) {
        throw new Error("Stripe session has no valid SoundStop order ID");
      }

      const orderResult = await client.query(
        `SELECT id, status, total_cents, currency, inventory_reserved
         FROM orders
         WHERE id = $1
         FOR UPDATE`,
        [orderId],
      );

      const order = orderResult.rows[0];

      if (!order) {
        throw new Error("Order referenced by Stripe does not exist");
      }

      if (
        Number(session.amount_total) !== Number(order.total_cents) ||
        session.currency !== order.currency.trim().toLowerCase()
      ) {
        throw new Error(
          "Stripe payment amount or currency does not match order",
        );
      }

      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : (session.payment_intent?.id ?? null);

      if (order.status === "pending" && order.inventory_reserved) {
        await client.query(
          `UPDATE orders
           SET status = 'confirmed',
               inventory_reserved = FALSE,
               reservation_expires_at = NULL
           WHERE id = $1`,
          [orderId],
        );

        await client.query(
          `UPDATE payments
           SET status = 'succeeded',
               stripe_checkout_session_id = $1,
               stripe_payment_intent_id = $2,
               paid_at = NOW()
           WHERE order_id = $3`,
          [session.id, paymentIntentId, orderId],
        );

        await client.query(
          `UPDATE carts
           SET status = 'converted'
           WHERE id = (
             SELECT cart_id FROM orders WHERE id = $1
           )
           AND status = 'active'`,
          [orderId],
        );
      } else if (order.status === "cancelled") {
        // A late payment after reservation release must not become an unpaid order.
        if (!paymentIntentId) {
          throw new Error(
            "Cannot refund late payment without a payment intent",
          );
        }

        await stripe.refunds.create(
          {
            payment_intent: paymentIntentId,
            metadata: { orderId, reason: "late_checkout_payment" },
          },
          {
            idempotencyKey: `soundstop-late-refund-${event.id}`,
          },
        );

        await client.query(
          `UPDATE orders SET status = 'refunded' WHERE id = $1`,
          [orderId],
        );

        await client.query(
          `UPDATE payments
           SET status = 'refunded',
               stripe_checkout_session_id = $1,
               stripe_payment_intent_id = $2
           WHERE order_id = $3`,
          [session.id, paymentIntentId, orderId],
        );
      }
    }

    await client.query("COMMIT");

    return res.json({ received: true });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Stripe webhook processing failed:", error.message);

    // Stripe retries non-2xx webhook deliveries.
    return res.status(500).json({
      success: false,
      message: "Webhook processing failed",
    });
  } finally {
    client.release();
  }
}
