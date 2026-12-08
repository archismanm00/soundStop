import { pool } from "../db/pool.js";

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const addressFields = [
  "recipient_name",
  "phone_number",
  "address_line1",
  "address_line2",
  "city",
  "state_region",
  "postal_code",
  "country_code",
];

function validAddressId(id) {
  return uuidRegex.test(id);
}

function validateAddress(data, partial = false) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "Request body must be a JSON object";
  }

  const requiredFields = [
    "recipient_name",
    "address_line1",
    "city",
    "postal_code",
    "country_code",
  ];

  for (const field of requiredFields) {
    if (!partial && !data[field]?.toString().trim()) {
      return `${field} is required`;
    }

    if (
      partial &&
      Object.hasOwn(data, field) &&
      !data[field]?.toString().trim()
    ) {
      return `${field} cannot be empty`;
    }
  }

  const limits = {
    recipient_name: 150,
    phone_number: 30,
    address_line1: 255,
    address_line2: 255,
    city: 100,
    state_region: 100,
    postal_code: 20,
  };

  for (const [field, maxLength] of Object.entries(limits)) {
    if (data[field] != null && typeof data[field] !== "string") {
      return `${field} must be a string`;
    }

    if (data[field] && data[field].length > maxLength) {
      return `${field} must not exceed ${maxLength} characters`;
    }
  }

  if (data.country_code !== undefined) {
    if (
      typeof data.country_code !== "string" ||
      !/^[a-zA-Z]{2}$/.test(data.country_code)
    ) {
      return "country_code must be a valid two-letter country code";
    }
  }

  if (data.is_default !== undefined && typeof data.is_default !== "boolean") {
    return "is_default must be a boolean";
  }

  return null;
}

async function findUserId(firebaseUid) {
  const result = await pool.query(
    "SELECT id FROM users WHERE firebase_uid = $1",
    [firebaseUid],
  );

  return result.rows[0]?.id;
}

// Create a shipping address
export async function createAddress(req, res) {
  const data = req.body;

  const validationError = validateAddress(data);

  if (validationError) {
    return res.status(400).json({
      success: false,
      message: validationError,
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const userResult = await client.query(
      `SELECT id FROM users
       WHERE firebase_uid = $1
       FOR UPDATE`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User profile not found. Synchronize your profile first.",
      });
    }

    const userId = userResult.rows[0].id;

    const countResult = await client.query(
      "SELECT COUNT(*) FROM addresses WHERE user_id = $1",
      [userId],
    );

    const isFirstAddress = Number(countResult.rows[0].count) === 0;
    const makeDefault = data.is_default === true || isFirstAddress;

    if (makeDefault) {
      await client.query(
        `UPDATE addresses
         SET is_default = FALSE
         WHERE user_id = $1 AND is_default = TRUE`,
        [userId],
      );
    }

    const result = await client.query(
      `INSERT INTO addresses (
         user_id,
         recipient_name,
         phone_number,
         address_line1,
         address_line2,
         city,
         state_region,
         postal_code,
         country_code,
         is_default
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        userId,
        data.recipient_name.trim(),
        data.phone_number || null,
        data.address_line1.trim(),
        data.address_line2 || null,
        data.city.trim(),
        data.state_region || null,
        data.postal_code.trim(),
        data.country_code.toUpperCase(),
        makeDefault,
      ],
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Address created successfully",
      address: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create address failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not create address",
    });
  } finally {
    client.release();
  }
}

// Retrieve all addresses belonging to the authenticated user
export async function getAddresses(req, res) {
  try {
    const userId = await findUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const result = await pool.query(
      `SELECT * FROM addresses
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC`,
      [userId],
    );

    return res.status(200).json({
      success: true,
      addresses: result.rows,
    });
  } catch (error) {
    console.error("Get addresses failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve addresses",
    });
  }
}

// Retrieve one address belonging to the authenticated user
export async function getAddress(req, res) {
  const { id } = req.params;

  if (!validAddressId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid address ID",
    });
  }

  try {
    const userId = await findUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const result = await pool.query(
      `SELECT * FROM addresses
       WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Address not found",
      });
    }

    return res.status(200).json({
      success: true,
      address: result.rows[0],
    });
  } catch (error) {
    console.error("Get address failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve address",
    });
  }
}

// Update an address
export async function updateAddress(req, res) {
  const { id } = req.params;
  const data = req.body;

  if (!validAddressId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid address ID",
    });
  }

  const validationError = validateAddress(data, true);

  if (validationError) {
    return res.status(400).json({
      success: false,
      message: validationError,
    });
  }

  const updates = addressFields.filter((field) => Object.hasOwn(data, field));

  if (data.is_default !== undefined) {
    updates.push("is_default");
  }

  if (updates.length === 0) {
    return res.status(400).json({
      success: false,
      message: "No valid address fields provided",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const userResult = await client.query(
      `SELECT id FROM users
       WHERE firebase_uid = $1
       FOR UPDATE`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const userId = userResult.rows[0].id;

    const addressResult = await client.query(
      `SELECT id, is_default FROM addresses
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [id, userId],
    );

    if (addressResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Address not found",
      });
    }

    if (
      data.is_default === false &&
      addressResult.rows[0].is_default === true
    ) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message:
          "Cannot remove the default status from your only default address. Set another address as default first.",
      });
    }

    if (data.is_default === true) {
      await client.query(
        `UPDATE addresses
         SET is_default = FALSE
         WHERE user_id = $1 AND is_default = TRUE`,
        [userId],
      );
    }

    const values = [];
    const assignments = updates.map((field) => {
      let value = data[field];

      if (field === "country_code") {
        value = value.toUpperCase();
      }

      if (
        ["recipient_name", "address_line1", "city", "postal_code"].includes(
          field,
        )
      ) {
        value = value.trim();
      }

      if (value === "") {
        value = null;
      }

      values.push(value);
      return `${field} = $${values.length}`;
    });

    values.push(id, userId);

    const result = await client.query(
      `UPDATE addresses
       SET ${assignments.join(", ")}
       WHERE id = $${values.length - 1}
         AND user_id = $${values.length}
       RETURNING *`,
      values,
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Address updated successfully",
      address: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update address failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not update address",
    });
  } finally {
    client.release();
  }
}

/*
// Delete an address
export async function deleteAddress(req, res) {
  const { id } = req.params;

  if (!validAddressId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid address ID",
    });
  }

  try {
    const userId = await findUserId(req.user.uid);

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const result = await pool.query(
      `DELETE FROM addresses
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, userId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Address not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Address deleted successfully",
      deleted_address_id: result.rows[0].id,
    });
  } catch (error) {
    console.error("Delete address failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not delete address",
    });
  }
}
*/

// Delete an address
export async function deleteAddress(req, res) {
  const { id } = req.params;

  if (!validAddressId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid address ID",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the user row to serialize address modifications
    const userResult = await client.query(
      `SELECT id FROM users
       WHERE firebase_uid = $1
       FOR UPDATE`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const userId = userResult.rows[0].id;

    // Verify ownership and check whether this is the default address
    const addressResult = await client.query(
      `SELECT id, is_default FROM addresses
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [id, userId],
    );

    if (addressResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Address not found",
      });
    }

    const wasDefault = addressResult.rows[0].is_default;

    const result = await client.query(
      `DELETE FROM addresses
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, userId],
    );

    // If the deleted address was the default, promote the newest remaining one
    if (wasDefault) {
      const nextAddress = await client.query(
        `SELECT id FROM addresses
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 1
         FOR UPDATE`,
        [userId],
      );

      if (nextAddress.rowCount > 0) {
        await client.query(
          `UPDATE addresses
           SET is_default = TRUE
           WHERE id = $1 AND user_id = $2`,
          [nextAddress.rows[0].id, userId],
        );
      }
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Address deleted successfully",
      deleted_address_id: result.rows[0].id,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Delete address failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not delete address",
    });
  } finally {
    client.release();
  }
}

// Set an address as the user's default shipping address
export async function setDefaultAddress(req, res) {
  const { id } = req.params;

  if (!validAddressId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid address ID",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const userResult = await client.query(
      `SELECT id FROM users
       WHERE firebase_uid = $1
       FOR UPDATE`,
      [req.user.uid],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    const userId = userResult.rows[0].id;

    const addressResult = await client.query(
      `SELECT id, is_default FROM addresses
        WHERE id = $1 AND user_id = $2
        FOR UPDATE`,
      [id, userId],
    );

    if (addressResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Address not found",
      });
    }

    await client.query(
      `UPDATE addresses
       SET is_default = FALSE
       WHERE user_id = $1 AND is_default = TRUE`,
      [userId],
    );

    const result = await client.query(
      `UPDATE addresses
       SET is_default = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [id, userId],
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Default address updated successfully",
      address: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Set default address failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not set default address",
    });
  } finally {
    client.release();
  }
}
