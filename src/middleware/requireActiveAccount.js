import { pool } from "../db/pool.js";

export async function requireActiveAccount(req, res, next) {
  try {
    const uid = req.user?.uid;

    if (!uid) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const result = await pool.query(
      "SELECT is_banned FROM users WHERE firebase_uid = $1 LIMIT 1",
      [uid]
    );

    if (result.rows[0]?.is_banned) {
      return res.status(403).json({
        success: false,
        message: "This account has been suspended.",
      });
    }

    next();
  } catch (error) {
    next(error);
  }
}

