import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";

import {
  createProduct,
  getProduct,
  getProducts,
  getMyProducts,
  updateMyProduct,
  deactivateMyProduct,
  addProductCategories,
  getProductCategories,
} from "../controllers/products.controller.js";

const router = Router();

router.post("/", requireAuth, createProduct);

// Seller's own listings. Keep /mine before /:id.
router.get("/mine", requireAuth, getMyProducts);
router.patch("/:id", requireAuth, updateMyProduct);
router.delete("/:id", requireAuth, deactivateMyProduct);

router.get("/", getProducts);
router.post("/:id/categories", requireAuth, addProductCategories);
router.get("/:id/categories", getProductCategories);
router.get("/:id", getProduct);

export default router;
