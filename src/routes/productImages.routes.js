import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";

import {
  imageUpload,
  handleImageUploadError,
  uploadProductImages,
  getProductImages,
  getProductImage,
  setPrimaryProductImage,
  deleteProductImage,
} from "../controllers/productImages.controller.js";

const router = Router();

// Public image retrieval.
router.get("/:id/images/:imageId", getProductImage);
router.get("/:id/images", getProductImages);

// Seller-only image management.
router.post(
  "/:id/images",
  requireAuth,
  imageUpload.array("images", 5),
  handleImageUploadError,
  uploadProductImages,
);

router.patch(
  "/:id/images/:imageId/primary",
  requireAuth,
  setPrimaryProductImage,
);

router.delete("/:id/images/:imageId", requireAuth, deleteProductImage);

export default router;
