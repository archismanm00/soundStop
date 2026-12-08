import { Router } from "express";
import {
  syncUserProfile,
  getCurrentUser,
  getUser,
} from "../controllers/users.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

router.post("/", requireAuth, syncUserProfile);
router.get("/me", requireAuth, getCurrentUser);
router.get("/:id", getUser);

export default router;
