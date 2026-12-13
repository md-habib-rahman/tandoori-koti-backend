import { Router } from "express";
import {
  getSettings,
  updateSettings,
} from "../controllers/settingsController.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.js";

const settingsRoutes = Router();

// Public read endpoint for checkout, delivery toggles, and buffet pricing
settingsRoutes.get("/", getSettings);

// Admin-only update endpoint
settingsRoutes.put("/admin", requireAuth, requireAdmin, updateSettings);

export default settingsRoutes;
