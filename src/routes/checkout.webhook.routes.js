import { Router } from "express";
import express from "express";
import { handleStripeWebhook } from "../controllers/checkout.controller.js";

const router = Router();

// Stripe requires the original raw request body for signature verification.
router.post(
  "/",
  express.raw({ type: "application/json" }),
  handleStripeWebhook,
);

export default router;
