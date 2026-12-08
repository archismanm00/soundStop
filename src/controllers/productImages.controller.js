import { randomUUID } from "node:crypto";
import path from "node:path";
import multer from "multer";
import { pool } from "../db/pool.js";

const MAX_IMAGES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_IMAGES,
  },
  fileFilter: (req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(
        new Error("Only JPEG, PNG, and WebP images are supported."),
      );
    }

    callback(null, true);
  },
});

function getVerifiedMimeType(buffer) {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function safeFileName(originalName) {
  return path
    .basename(originalName || "image")
    .replace(/[^\w.-]/g, "_")
    .slice(0, 255);
}

async function verifyProductOwnership(client, productId, firebaseUid) {
  const result = await client.query(
    `SELECT p.id
     FROM products p
     JOIN seller_profiles sp ON sp.id = p.seller_id
     JOIN users u ON u.id = sp.user_id
     WHERE p.id = $1
       AND u.firebase_uid = $2
     FOR UPDATE OF p`,
    [productId, firebaseUid],
  );

  return result.rowCount > 0;
}

// POST /api/products/:id/images
export async function uploadProductImages(req, res) {
  const { id: productId } = req.params;

  if (!uuidRegex.test(productId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  if (!req.files?.length) {
    return res.status(400).json({
      success: false,
      message: "Select at least one image to upload",
    });
  }

  const verifiedFiles = [];

  for (const file of req.files) {
    const mimeType = getVerifiedMimeType(file.buffer);

    if (!mimeType || mimeType !== file.mimetype) {
      return res.status(400).json({
        success: false,
        message: `Invalid image file: ${file.originalname}`,
      });
    }

    verifiedFiles.push({
      buffer: file.buffer,
      mimeType,
      fileName: safeFileName(file.originalname),
      fileSize: file.size,
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const ownsProduct = await verifyProductOwnership(
      client,
      productId,
      req.user.uid,
    );

    if (!ownsProduct) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify this product",
      });
    }

    const countResult = await client.query(
      `SELECT COUNT(*)::integer AS image_count
       FROM product_images
       WHERE product_id = $1`,
      [productId],
    );

    const existingCount = countResult.rows[0].image_count;

    if (existingCount + verifiedFiles.length > MAX_IMAGES) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: `A product can have at most ${MAX_IMAGES} images. You can add ${Math.max(0, MAX_IMAGES - existingCount)} more.`,
      });
    }

    const insertedImages = [];

    for (let index = 0; index < verifiedFiles.length; index++) {
      const file = verifiedFiles[index];
      const imageId = randomUUID();
      const imageUrl = `/api/products/${productId}/images/${imageId}`;
      const displayOrder = existingCount + index;
      const isPrimary = existingCount === 0 && index === 0;

      const result = await client.query(
        `INSERT INTO product_images (
           id,
           product_id,
           image_url,
           image_data,
           mime_type,
           file_name,
           file_size,
           display_order,
           is_primary
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING
           id,
           product_id,
           image_url,
           mime_type,
           file_name,
           file_size,
           display_order,
           is_primary,
           created_at`,
        [
          imageId,
          productId,
          imageUrl,
          file.buffer,
          file.mimeType,
          file.fileName,
          file.fileSize,
          displayOrder,
          isPrimary,
        ],
      );

      insertedImages.push(result.rows[0]);
    }

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Product images uploaded successfully",
      images: insertedImages,
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("Upload product images failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not upload product images",
    });
  } finally {
    client?.release();
  }
}

// GET /api/products/:id/images/:imageId
export async function getProductImage(req, res) {
  const { id: productId, imageId } = req.params;

  if (!uuidRegex.test(productId) || !uuidRegex.test(imageId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid image or product ID",
    });
  }

  try {
    const result = await pool.query(
      `SELECT image_data, mime_type, file_size
       FROM product_images
       WHERE id = $1 AND product_id = $2`,
      [imageId, productId],
    );

    if (result.rowCount === 0 || !result.rows[0].image_data) {
      return res.status(404).json({
        success: false,
        message: "Image not found",
      });
    }

    const image = result.rows[0];

    res.set({
      "Content-Type": image.mime_type,
      "Content-Length": image.file_size,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    });

    return res.status(200).send(image.image_data);
  } catch (error) {
    console.error("Get product image failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve product image",
    });
  }
}

// GET /api/products/:id/images
export async function getProductImages(req, res) {
  const { id: productId } = req.params;

  if (!uuidRegex.test(productId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  try {
    const result = await pool.query(
      `SELECT
         id,
         product_id,
         image_url,
         mime_type,
         file_name,
         file_size,
         display_order,
         is_primary,
         created_at
       FROM product_images
       WHERE product_id = $1
       ORDER BY display_order ASC, created_at ASC`,
      [productId],
    );

    return res.status(200).json({
      success: true,
      count: result.rowCount,
      images: result.rows,
    });
  } catch (error) {
    console.error("Get product images failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve product images",
    });
  }
}

// PATCH /api/products/:id/images/:imageId/primary
export async function setPrimaryProductImage(req, res) {
  const { id: productId, imageId } = req.params;

  if (!uuidRegex.test(productId) || !uuidRegex.test(imageId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid image or product ID",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const ownsProduct = await verifyProductOwnership(
      client,
      productId,
      req.user.uid,
    );

    if (!ownsProduct) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify this product",
      });
    }

    const image = await client.query(
      `SELECT id
       FROM product_images
       WHERE id = $1 AND product_id = $2`,
      [imageId, productId],
    );

    if (image.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Image not found",
      });
    }

    await client.query(
      `UPDATE product_images
       SET is_primary = FALSE
       WHERE product_id = $1`,
      [productId],
    );

    await client.query(
      `UPDATE product_images
       SET is_primary = TRUE
       WHERE id = $1 AND product_id = $2`,
      [imageId, productId],
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Primary image updated",
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("Set primary image failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not update primary image",
    });
  } finally {
    client?.release();
  }
}

// DELETE /api/products/:id/images/:imageId
export async function deleteProductImage(req, res) {
  const { id: productId, imageId } = req.params;

  if (!uuidRegex.test(productId) || !uuidRegex.test(imageId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid image or product ID",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const ownsProduct = await verifyProductOwnership(
      client,
      productId,
      req.user.uid,
    );

    if (!ownsProduct) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify this product",
      });
    }

    const deleted = await client.query(
      `DELETE FROM product_images
       WHERE id = $1 AND product_id = $2
       RETURNING is_primary`,
      [imageId, productId],
    );

    if (deleted.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Image not found",
      });
    }

    if (deleted.rows[0].is_primary) {
      const nextImage = await client.query(
        `SELECT id
         FROM product_images
         WHERE product_id = $1
         ORDER BY display_order ASC, created_at ASC
         LIMIT 1`,
        [productId],
      );

      if (nextImage.rowCount > 0) {
        await client.query(
          `UPDATE product_images
           SET is_primary = TRUE
           WHERE id = $1`,
          [nextImage.rows[0].id],
        );
      }
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Product image deleted",
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("Delete product image failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not delete product image",
    });
  } finally {
    client?.release();
  }
}

// Convert Multer errors into normal API responses.
export function handleImageUploadError(error, req, res, next) {
  if (error instanceof multer.MulterError) {
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Each image must be 5 MB or smaller."
        : error.code === "LIMIT_FILE_COUNT"
          ? `You can upload at most ${MAX_IMAGES} images at a time.`
          : error.message;

    return res.status(400).json({
      success: false,
      message,
    });
  }

  if (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Invalid image upload",
    });
  }

  next();
}
