import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { checkoutLimiter } from "../middleware/rateLimit.js";
import {
  previewCheckout,
  createCheckoutSession,
  getCheckoutStatus,
} from "../controllers/checkout.controller.js";
import { requireActiveAccount } from "../middleware/requireActiveAccount.js";

const router = Router();

router.use(checkoutLimiter);
router.use(requireAuth);
router.use(requireActiveAccount);

router.post("/preview", previewCheckout);
router.post("/session", createCheckoutSession);
router.get("/:id", getCheckoutStatus);

export default router;
