import { Router } from "express";
import { createDeliveryOrder } from "../controllers/deliveryController.js";
import { contactRateLimiter } from "../middlewares/contactRateLimiter.js";
import verifyRecaptcha from "../middlewares/verifyCaptcha.js";
import verifyToken from "../middlewares/verifyToken.js";
// import { verifyToken } from "../middlewares/auth.js";
import {
  getDeliveryBoard,
  getDeliveryMediums,
  updateDeliveryOrderFee,
  updateDeliveryOrderStatus,
} from "../controllers/deliveryAdminController.js";
import { getDeliveryReport } from "../controllers/deliveryReportController.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.js";

const router = Router();

// Public: Place an order
router.post("/", contactRateLimiter, verifyRecaptcha, createDeliveryOrder);

// Admin: Query orders & update statuses
router.get("/admin/board", requireAuth, requireAdmin, getDeliveryBoard);
router.get("/admin/mediums", requireAuth, requireAdmin, getDeliveryMediums); // NEW: riders and services used before
router.get("/admin/report", requireAuth, requireAdmin, getDeliveryReport); // NEW: ?from=YYYY-MM-DD&to=YYYY-MM-DD
router.patch(
  "/admin/orders/:id/status",
  requireAuth,
  requireAdmin,
  updateDeliveryOrderStatus,
);
router.patch(
  "/admin/orders/:id/fee",
  requireAuth,
  requireAdmin,
  updateDeliveryOrderFee,
);

export default router;
