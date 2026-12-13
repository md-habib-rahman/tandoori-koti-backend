import express from "express";
import {
  getPublicShowcase,
  getAdminShowcase,
  getTrashedShowcase,
  createShowcaseSection,
  updateShowcaseSection,
  deleteShowcaseSection,
  restoreShowcaseSection,
} from "../controllers/menuShowcaseController.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.js";

const router = express.Router();

// Public storefront route
router.get("/", getPublicShowcase);

// Dashboard management routes
router.get("/admin", requireAuth, requireAdmin, getAdminShowcase);
router.get("/trash", requireAuth, requireAdmin, getTrashedShowcase);
router.post("/", requireAuth, requireAdmin, createShowcaseSection);
router.put("/:id", requireAuth, requireAdmin, updateShowcaseSection);
router.delete("/:id", requireAuth, requireAdmin, deleteShowcaseSection);
router.patch("/:id/restore", requireAuth, requireAdmin, restoreShowcaseSection);

export default router;