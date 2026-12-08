import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";

import {
  createAddress,
  getAddresses,
  getAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} from "../controllers/addresses.controller.js";

const router = Router();

router.post("/", requireAuth, createAddress);
router.get("/", requireAuth, getAddresses);
router.get("/:id", requireAuth, getAddress);
router.patch("/:id", requireAuth, updateAddress);
router.delete("/:id", requireAuth, deleteAddress);
router.patch("/:id/default", requireAuth, setDefaultAddress);

export default router;
