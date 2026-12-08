import { Router } from "express";
import { createSeller, getSeller } from "../controllers/sellers.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

router.post("/", requireAuth, createSeller);
router.get("/:id", getSeller);

export default router;
