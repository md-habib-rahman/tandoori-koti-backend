import { Router } from "express";
import {
  getRegularMenu,
  getTrashedRegularMenu,
  getBuffetSchedule,
  createRegularItem,
  updateRegularItem,
  deleteRegularItem,
  restoreRegularItem,
  assignBuffetMenu,
  deleteBuffetMenu,
  getBuffetScheduleAdmin,
} from "../controllers/menuController.js";
import { getChefPicks } from "../controllers/chefPicksController.js";
import { requireAdmin, requireAuth } from "../middlewares/auth.js";

const router = Router();

// Public endpoints
router.get("/regular", getRegularMenu);
router.get("/buffet", getBuffetSchedule);
router.get("/chef-picks", getChefPicks);

// Protected admin endpoints
router.get("/regular/trash", requireAuth, requireAdmin, getTrashedRegularMenu);
router.post("/regular", requireAuth, requireAdmin, createRegularItem);
router.put("/regular/:id", requireAuth, requireAdmin, updateRegularItem);
router.delete("/regular/:id", requireAuth, requireAdmin, deleteRegularItem);
router.patch(
  "/regular/:id/restore",
  requireAuth,
  requireAdmin,
  restoreRegularItem,
);

router.get("/buffetAdmin", requireAuth, requireAdmin, getBuffetScheduleAdmin);
router.post("/buffet", requireAuth, requireAdmin, assignBuffetMenu);
router.delete("/buffet/:id", requireAuth, requireAdmin, deleteBuffetMenu);

export default router;
