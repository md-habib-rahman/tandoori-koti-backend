import express from "express";
import {
  getPublicCategories,
  getAdminCategories,
  getTrashedCategories,
  createMenuCategory,
  updateMenuCategory,
  deleteMenuCategory,
  restoreMenuCategory,
} from "../controllers/menuCategoryController.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.js";

const router = express.Router();

router.get("/", getPublicCategories);

router.get("/admin", requireAuth, requireAdmin, getAdminCategories);
router.get("/trash", requireAuth, requireAdmin, getTrashedCategories);
router.post("/", requireAuth, requireAdmin, createMenuCategory);
router.put("/:id", requireAuth, requireAdmin, updateMenuCategory);
router.delete("/:id", requireAuth, requireAdmin, deleteMenuCategory);
router.patch("/:id/restore", requireAuth, requireAdmin, restoreMenuCategory);

export default router;
