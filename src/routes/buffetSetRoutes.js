import express from "express";
import {
  getCurrentPublicBuffet,
  getAdminBuffetSets,
  getTrashedBuffetSets,
  updateRotationConfig,
  createBuffetSet,
  updateBuffetSet,
  deleteBuffetSet,
  restoreBuffetSet,
} from "../controllers/buffetSetController.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.js";

const router = express.Router();

// Public storefront endpoint (current week Mon-Sat rotating set + Sunday special)
router.get("/current", getCurrentPublicBuffet);

// Admin dashboard endpoints
router.get("/admin", requireAuth, requireAdmin, getAdminBuffetSets);
router.get("/trash", requireAuth, requireAdmin, getTrashedBuffetSets);
router.put("/config", requireAuth, requireAdmin, updateRotationConfig);
router.post("/", requireAuth, requireAdmin, createBuffetSet);
router.put("/:id", requireAuth, requireAdmin, updateBuffetSet);
router.delete("/:id", requireAuth, requireAdmin, deleteBuffetSet);
router.patch("/:id/restore", requireAuth, requireAdmin, restoreBuffetSet);

export default router;
