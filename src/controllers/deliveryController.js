import prisma from "../config/db.js";
export const ACTIVE_STATUSES = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY"];
import { getDeliveryFee, roundMoney } from "../utils/deliveryFee.js"; // NEW

const TRANSITIONS = {
  PENDING: ["PREPARING", "CANCELLED"],
  PREPARING: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

const MAX_MEDIUM_LENGTH = 60;
const MAX_DELIVERY_FEE = 500;

function cleanMediumName(raw) {
  if (raw === undefined || raw === null) return null;
  const text = String(raw).replace(/\s+/g, " ").trim();
  if (text === "") return null;
  return text.length > MAX_MEDIUM_LENGTH ? "TOO_LONG" : text;
}

function parseDeliveryFee(raw) {
  // Undefined means the caller didn't send a fee field at all
  if (raw === undefined) return { provided: false, value: null };
  // Empty string or null means blank -> free delivery (0)
  if (raw === null || String(raw).trim() === "") {
    return { provided: true, value: 0 };
  }
  const num = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(num) || num < 0 || num > MAX_DELIVERY_FEE) {
    return {
      provided: true,
      error: `Delivery fee must be between €0 and €${MAX_DELIVERY_FEE}.`,
    };
  }
  return { provided: true, value: Math.round(num * 100) / 100 };
}

async function useExistingSpelling(name) {
  const rows = await prisma.deliveryOrder.findMany({
    where: { deliveryMedium: { not: null } },
    distinct: ["deliveryMedium"],
    select: { deliveryMedium: true },
  });
  const match = rows.find(
    (r) => r.deliveryMedium.toLowerCase() === name.toLowerCase(),
  );
  return match ? match.deliveryMedium : name;
}

const generateOrderNumber = () => {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `TK-${dateStr}-${randomStr}`;
};

// 1. Submit Delivery Order (Public)
export const createDeliveryOrder = async (req, res) => {
  try {
    const {
      customerName,
      customerPhone,
      deliveryAddress,
      postalCode,
      notes,
      items, // Array of { id: string, quantity: number }
    } = req.body;

    if (
      !customerName ||
      !customerPhone ||
      !deliveryAddress ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Customer name, phone, address, and at least one item are required.",
      });
    }

    // Extract item IDs and query database to fetch verified current prices
    const itemIds = items.map((i) => i.id);
    const dbDishes = await prisma.regularMenu.findMany({
      where: { id: { in: itemIds } },
    });

    if (dbDishes.length !== items.length) {
      return res.status(400).json({
        success: false,
        message:
          "One or more selected dishes were not found or are no longer available.",
      });
    }

    // Calculate real total from DB prices
    let calculatedTotal = 0;
    const orderItemsData = items.map((item) => {
      const dish = dbDishes.find((d) => d.id === item.id);
      const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
      calculatedTotal += dish.price * qty;

      return {
        menuItemId: dish.id,
        dishNameEn: dish.nameEn,
        dishNameFi: dish.nameFi,
        quantity: qty,
        unitPrice: dish.price,
      };
    });

    const settings = await prisma.settings.findUnique({ where: { id: 1 } });
    const deliveryFee = null;

    // Create the order and items in a single transaction
    const newOrder = await prisma.deliveryOrder.create({
      data: {
        orderNumber: generateOrderNumber(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        postalCode: postalCode ? postalCode.trim() : null,
        notes: notes ? notes.trim() : null,
        // totalPrice: parseFloat(calculatedTotal.toFixed(2)),
        totalPrice: roundMoney(calculatedTotal + deliveryFee),
        deliveryFee,
        menuTotal: calculatedTotal,
        paymentMethod: "CASH_ON_DELIVERY",
        status: "PENDING",
        items: {
          create: orderItemsData,
        },
      },
      include: {
        items: true,
      },
    });

    return res.status(201).json({
      success: true,
      message:
        "Order placed successfully. Payment will be collected upon delivery.",
      data: newOrder,
    });
  } catch (error) {
    console.error("Create Delivery Order Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error while placing delivery order.",
    });
  }
};

export const getDeliveryBoard = async (req, res) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const orders = await prisma.deliveryOrder.findMany({
      where: {
        OR: [
          { status: { in: ACTIVE_STATUSES } },
          { createdAt: { gte: since } },
        ],
      },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return res.json({
      success: true,
      data: orders,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Get Delivery Board Error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not load delivery orders." });
  }
};

export const getDeliveryMediums = async (req, res) => {
  try {
    const rows = await prisma.deliveryOrder.groupBy({
      by: ["deliveryMedium"],
      where: { deliveryMedium: { not: null } },
      _count: { _all: true },
      _max: { createdAt: true },
    });

    const data = rows
      .filter((r) => r.deliveryMedium)
      .sort((a, b) => b._max.createdAt - a._max.createdAt)
      .map((r) => ({
        name: r.deliveryMedium,
        count: r._count._all,
        lastUsedAt: r._max.createdAt,
      }));

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Get Delivery Mediums Error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not load delivery options." });
  }
};

// PATCH /api/delivery/admin/orders/:id/status
// Body: { status, cancelReason?, deliveryMedium?, deliveryFee? }
export const updateDeliveryOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, cancelReason, deliveryMedium, deliveryFee } = req.body;

    if (!Object.keys(TRANSITIONS).includes(status)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid status." });
    }
    if (cancelReason !== undefined && String(cancelReason).length > 300) {
      return res
        .status(400)
        .json({ success: false, message: "Cancel reason is too long." });
    }

    const cleaned = cleanMediumName(deliveryMedium);
    if (cleaned === "TOO_LONG") {
      return res.status(400).json({
        success: false,
        message: `The delivery name must be ${MAX_MEDIUM_LENGTH} characters or fewer.`,
      });
    }

    const parsedFee = parseDeliveryFee(deliveryFee);
    if (parsedFee.error) {
      return res.status(400).json({ success: false, message: parsedFee.error });
    }

    const order = await prisma.deliveryOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found." });
    }

    if (!TRANSITIONS[order.status]?.includes(status)) {
      return res.status(409).json({
        success: false,
        message: `This order is already "${order.status}", so it cannot be changed to "${status}".`,
      });
    }

    let medium;
    if (status === "OUT_FOR_DELIVERY") {
      medium = cleaned
        ? await useExistingSpelling(cleaned)
        : order.deliveryMedium;
      if (!medium) {
        return res.status(400).json({
          success: false,
          message:
            "Choose who delivers this order (a rider or a delivery service).",
        });
      }
    }

    // Calculate fee & total price when accepting or dispatching
    const feeUpdate = {};
    if (status === "PREPARING" || status === "OUT_FOR_DELIVERY") {
      const effectiveFee = parsedFee.provided
        ? parsedFee.value
        : Number(order.deliveryFee ?? 0);

      // Use menuTotal if populated, otherwise sum line items safely
      const itemsSum = order.items.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0,
      );
      const foodTotal = order.menuTotal > 0 ? order.menuTotal : itemsSum;

      feeUpdate.menuTotal = Math.round(foodTotal * 100) / 100;
      feeUpdate.deliveryFee = effectiveFee;
      feeUpdate.totalPrice = Math.round((foodTotal + effectiveFee) * 100) / 100;
    }

    const result = await prisma.deliveryOrder.updateMany({
      where: { id, status: order.status },
      data: {
        status,
        ...feeUpdate,
        ...(status === "OUT_FOR_DELIVERY" ? { deliveryMedium: medium } : {}),
        ...(status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
        ...(status === "CANCELLED" && { updatedAt: new Date() }),
      },
    });

    if (result.count === 0) {
      return res.status(409).json({
        success: false,
        message:
          "Someone else just updated this order. Refresh to see the latest status.",
      });
    }

    const updated = await prisma.deliveryOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update Delivery Order Status Error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not update the order." });
  }
};
