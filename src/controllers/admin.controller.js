import { pool } from "../db/pool.js";

const adminUids = () =>
  (process.env.ADMIN_FIREBASE_UIDS || "")
    .split(",")
    .map((uid) => uid.trim())
    .filter(Boolean);

export async function getAdminOverview(req, res, next) {
  try {
    const [users, products, orders, payments] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_banned = FALSE)::int AS active,
          COUNT(*) FILTER (WHERE is_banned = TRUE)::int AS banned
        FROM users
      `),
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE status = 'active' AND admin_hidden = FALSE
          )::int AS active,
          COUNT(*) FILTER (WHERE admin_hidden = TRUE)::int AS hidden
        FROM products
      `),
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'shipped')::int AS shipped,
          COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered
        FROM orders
      `),
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'succeeded')::int AS successful,
          COALESCE(
            SUM(amount_cents) FILTER (WHERE status = 'succeeded'), 0
          )::bigint AS revenue_cents
        FROM payments
      `),
    ]);

    res.json({
      success: true,
      overview: {
        users: users.rows[0],
        listings: products.rows[0],
        orders: orders.rows[0],
        payments: payments.rows[0],
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminUsers(req, res, next) {
  try {
    const result = await pool.query(`
      SELECT
        id, email, display_name, profile_image_url,
        is_banned, banned_at, ban_reason, created_at
      FROM users
      ORDER BY created_at DESC
      LIMIT 200
    `);

    res.json({
      success: true,
      count: result.rowCount,
      users: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function setUserBan(req, res, next) {
  try {
    const { id } = req.params;
    const banned = req.body.banned === true;
    const reason = String(req.body.reason || "").trim().slice(0, 500);

    const existing = await pool.query(
      "SELECT id, firebase_uid FROM users WHERE id = $1",
      [id]
    );

    if (!existing.rowCount) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (adminUids().includes(existing.rows[0].firebase_uid)) {
      return res.status(400).json({
        success: false,
        message: "An administrator account cannot be banned here.",
      });
    }

    const result = await pool.query(
      `
        UPDATE users
        SET
          is_banned = $2,
          banned_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
          ban_reason = CASE WHEN $2 THEN NULLIF($3, '') ELSE NULL END,
          updated_at = NOW()
        WHERE id = $1
        RETURNING id, email, display_name, is_banned, banned_at, ban_reason
      `,
      [id, banned, reason]
    );

    res.json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminListings(req, res, next) {
  try {
    const result = await pool.query(`
      SELECT
        p.id, p.title, p.description, p.price_cents,
        p.condition, p.status, p.inventory_quantity,
        p.admin_hidden, p.admin_hidden_at, p.admin_hidden_reason,
        p.created_at,
        sp.store_name AS seller_store_name,
        u.email AS seller_email
      FROM products p
      LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
      LEFT JOIN users u ON u.id = sp.user_id
      ORDER BY p.created_at DESC
      LIMIT 200
    `);

    res.json({
      success: true,
      count: result.rowCount,
      listings: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function setListingHidden(req, res, next) {
  try {
    const { id } = req.params;
    const hidden = req.body.hidden === true;
    const reason = String(req.body.reason || "").trim().slice(0, 500);

    let result;

    if (hidden) {
      result = await pool.query(
        `
          UPDATE products
          SET
            admin_previous_status =
              CASE WHEN admin_hidden THEN admin_previous_status ELSE status END,
            status = 'inactive',
            admin_hidden = TRUE,
            admin_hidden_at = NOW(),
            admin_hidden_reason = NULLIF($2, ''),
            updated_at = NOW()
          WHERE id = $1
          RETURNING id, title, status, admin_hidden
        `,
        [id, reason]
      );
    } else {
      result = await pool.query(
        `
          UPDATE products
          SET
            status = COALESCE(admin_previous_status, 'active'::product_status),
            admin_previous_status = NULL,
            admin_hidden = FALSE,
            admin_hidden_at = NULL,
            admin_hidden_reason = NULL,
            updated_at = NOW()
          WHERE id = $1
          RETURNING id, title, status, admin_hidden
        `,
        [id]
      );
    }

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Listing not found.",
      });
    }

    res.json({
      success: true,
      listing: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

