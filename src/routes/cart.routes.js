import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cart.controller.js";

const router = Router();

router.get("/", requireAuth, getCart);
router.post("/items", requireAuth, addCartItem);
router.patch("/items/:productId", requireAuth, updateCartItem);
router.delete("/items/:productId", requireAuth, removeCartItem);
router.delete("/", requireAuth, clearCart);

export default router;
