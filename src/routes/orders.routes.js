import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  getOrders,
  getOrder,
  getSellerOrders,
} from "../controllers/orders.controller.js";
import { shipSellerOrderItem } from "../controllers/fulfillment.controller.js";
import { requireActiveAccount } from "../middleware/requireActiveAccount.js";

const router = Router();

router.use(requireAuth);
router.use(requireActiveAccount);

router.get("/", getOrders);
router.get("/seller", getSellerOrders);

// Seller fulfillment
router.patch("/seller/items/:itemId/ship", shipSellerOrderItem);

// Keep this after the more specific routes.
router.get("/:id", getOrder);

export default router;
