import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import {
  getAdminOverview,
  getAdminUsers,
  setUserBan,
  getAdminListings,
  setListingHidden,
} from "../controllers/admin.controller.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/overview", getAdminOverview);

router.get("/users", getAdminUsers);
router.patch("/users/:id/ban", (req, res, next) => {
  req.body = { ...req.body, banned: true };
  next();
}, setUserBan);
router.patch("/users/:id/unban", (req, res, next) => {
  req.body = { ...req.body, banned: false };
  next();
}, setUserBan);

router.get("/listings", getAdminListings);
router.patch("/listings/:id/hide", (req, res, next) => {
  req.body = { ...req.body, hidden: true };
  next();
}, setListingHidden);
router.patch("/listings/:id/restore", (req, res, next) => {
  req.body = { ...req.body, hidden: false };
  next();
}, setListingHidden);

export default router;
