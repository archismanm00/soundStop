import { pool } from "../db/pool.js";

export async function syncUserProfile(req, res) {
  const { uid, email, name, picture } = req.user;

  if (!uid || !email) {
    return res.status(400).json({
      success: false,
      message: "Firebase account must have a valid email address",
    });
  }

  const firebaseDisplayName =
    typeof name === "string" && name.trim() ? name.trim().slice(0, 100) : null;

  // New accounts need a display name because the database requires one.
  const displayName = firebaseDisplayName || email.split("@")[0].slice(0, 100);

  const profileImageUrl =
    typeof picture === "string" && picture.trim() ? picture.trim() : null;

  try {
    const result = await pool.query(
      `INSERT INTO users (
         firebase_uid,
         email,
         display_name,
         profile_image_url
       )
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (firebase_uid)
       DO UPDATE SET
         email = EXCLUDED.email,
         display_name = COALESCE($5, users.display_name),
         profile_image_url = COALESCE($6, users.profile_image_url),
         updated_at = NOW()
       RETURNING id, email, display_name, profile_image_url, created_at`,
      [
        uid,
        email.toLowerCase(),
        displayName,
        profileImageUrl,
        firebaseDisplayName,
        profileImageUrl,
      ],
    );

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "This email address is already associated with another account",
      });
    }

    console.error("Sync user profile failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not synchronize user profile",
    });
  }
}

/*
export async function syncUserProfile(req, res) {
  const { uid, email, name, picture } = req.user;

  if (!uid || !email) {
    return res.status(400).json({
      success: false,
      message: "Firebase account must have a valid email address",
    });
  }

  const displayName = (name || email.split("@")[0]).trim().slice(0, 100);

  try {
    const result = await pool.query(
      `INSERT INTO users (
         firebase_uid,
         email,
         display_name,
         profile_image_url
       )
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (firebase_uid)
       DO UPDATE SET
         email = EXCLUDED.email,
         display_name = EXCLUDED.display_name,
         profile_image_url = EXCLUDED.profile_image_url,
         updated_at = NOW()
       RETURNING id, email, display_name, profile_image_url, created_at`,
      [uid, email.toLowerCase(), displayName, picture],
    );

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "This email address is already associated with another account",
      });
    }

    console.error("Sync user profile failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not synchronize user profile",
    });
  }
}*/

export async function getCurrentUser(req, res) {
  try {
    const result = await pool.query(
      `SELECT id, email, display_name, profile_image_url, created_at
       FROM users
       WHERE firebase_uid = $1`,
      [req.user.uid],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User profile not found. Synchronize your profile first.",
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Get current user failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve user profile",
    });
  }
}

/*
export async function getUser(req, res) {
  const { id } = req.params;

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid user ID",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, email, display_name, profile_image_url, created_at
       FROM users
       WHERE id = $1`,
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Get user failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve user",
    });
  }
}
*/

// Retrieve a public user profile
export async function getUser(req, res) {
  const { id } = req.params;

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid user ID",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, display_name, profile_image_url, created_at
       FROM users
       WHERE id = $1`,
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Get user failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve user",
    });
  }
}
