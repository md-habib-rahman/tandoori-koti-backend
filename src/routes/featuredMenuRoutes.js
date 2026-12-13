import express from "express";
import {
  getPublicFeaturedMenu,
  getAdminFeaturedMenu,
  getTrashedFeaturedMenu,
  createFeaturedCategory,
  updateFeaturedCategory,
  deleteFeaturedCategory,
  restoreFeaturedCategory,
} from "../controllers/featuredMenuController.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.js";

const router = express.Router();

// Public homepage route
router.get("/", getPublicFeaturedMenu);

// Dashboard routes
router.get("/admin", requireAuth, requireAdmin, getAdminFeaturedMenu);
router.get("/trash", requireAuth, requireAdmin, getTrashedFeaturedMenu);
router.post("/", requireAuth, requireAdmin, createFeaturedCategory);
router.put("/:id", requireAuth, requireAdmin, updateFeaturedCategory);
router.delete("/:id", requireAuth, requireAdmin, deleteFeaturedCategory);
router.patch("/:id/restore", requireAuth, requireAdmin, restoreFeaturedCategory);

export default router;