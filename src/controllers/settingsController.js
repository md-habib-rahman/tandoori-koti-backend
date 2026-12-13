import prisma from "../config/db.js";

const DEFAULT_SETTINGS = {
  id: 1,
  isDeliveryFee: false,
  isEnableDelivery: false,
  deliveryFee: null,
  isVat: false,
  VatAmount: null,
  isTax: false,
  taxAmount: null,
  isServiceCharge: false,
  serviceChargeAmount: null,
  lunchBuffetPrice: null,
  lunchChildPrice: null,
  luchTakewayPrice: null,
  lunchBuffetPriceWeekend: null,
};

const BOOLEAN_FIELDS = [
  "isDeliveryFee",
  "isEnableDelivery",
  "isVat",
  "isTax",
  "isServiceCharge",
];

const AMOUNT_FIELDS = [
  "deliveryFee",
  "VatAmount",
  "taxAmount",
  "serviceChargeAmount",
  "lunchBuffetPrice",
  "lunchChildPrice",
  "luchTakewayPrice",
  "lunchBuffetPriceWeekend",
];

const REQUIRED_AMOUNT_BY_TOGGLE = {
  isDeliveryFee: "deliveryFee",
  isVat: "VatAmount",
  isTax: "taxAmount",
  isServiceCharge: "serviceChargeAmount",
};

function parseNullableNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  return num;
}

function validateSettings(body) {
  const errors = [];

  for (const field of BOOLEAN_FIELDS) {
    if (typeof body[field] !== "boolean") {
      errors.push(`${field} must be a boolean.`);
    }
  }

  for (const field of AMOUNT_FIELDS) {
    const parsed = parseNullableNumber(body[field]);
    if (parsed === null) {
      continue;
    }
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.push(`${field} must be a non-negative number or null.`);
    }
  }

  for (const [toggle, amountField] of Object.entries(
    REQUIRED_AMOUNT_BY_TOGGLE,
  )) {
    const parsed = parseNullableNumber(body[amountField]);
    if (body[toggle] === true && parsed === null) {
      errors.push(`${amountField} is required when ${toggle} is enabled.`);
    }
  }

  return errors;
}

function normalizeSettings(body) {
  return {
    isDeliveryFee: body.isDeliveryFee,
    isEnableDelivery: body.isEnableDelivery,
    deliveryFee: parseNullableNumber(body.deliveryFee),
    isVat: body.isVat,
    VatAmount: parseNullableNumber(body.VatAmount),
    isTax: body.isTax,
    taxAmount: parseNullableNumber(body.taxAmount),
    isServiceCharge: body.isServiceCharge,
    serviceChargeAmount: parseNullableNumber(body.serviceChargeAmount),
    lunchBuffetPrice: parseNullableNumber(body.lunchBuffetPrice),
    lunchChildPrice: parseNullableNumber(body.lunchChildPrice),
    luchTakewayPrice: parseNullableNumber(body.luchTakewayPrice),
    lunchBuffetPriceWeekend: parseNullableNumber(body.lunchBuffetPriceWeekend),
  };
}

// GET /api/settings
// Public read endpoint for checkout, delivery status, and buffet pricing.
export const getSettings = async (req, res) => {
  try {
    const settings = await prisma.settings.findUnique({
      where: { id: 1 },
    });
    // console.log(settings);
    return res.status(200).json({
      success: true,
      data: settings ?? DEFAULT_SETTINGS,
    });
  } catch (error) {
    console.error("getSettings error:", error);

    return res.status(500).json({
      success: false,
      error: "Failed to fetch settings.",
    });
  }
};

// PUT /api/settings/admin
// Admin-only update endpoint.
export const updateSettings = async (req, res) => {
  try {
    const errors = validateSettings(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: errors.join(" "),
      });
    }

    const data = normalizeSettings(req.body);

    const settings = await prisma.settings.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        ...data,
      },
      update: data,
    });

    return res.status(200).json({
      success: true,
      message: "Settings updated successfully.",
      data: settings,
    });
  } catch (error) {
    console.error("updateSettings error:", error);

    return res.status(500).json({
      success: false,
      error: "Failed to update settings.",
    });
  }
};
