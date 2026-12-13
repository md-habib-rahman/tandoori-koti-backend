import prisma, { basePrisma } from "../config/db.js";
import {
  getMondayUtcFromHelsinkiDate,
  getIsoWeekNumber,
  resolveActiveRotatingSet,
} from "../utils/buffetRotation.js";

const formatSet = (set) => ({
  id: set.id,
  type: set.type,
  nameEn: set.nameEn,
  nameFi: set.nameFi,
  rotationOrder: set.rotationOrder,
  isActive: set.isActive,
  deletedAt: set.deletedAt || null,
  dishes: set.dishes || [],
});

// Race-safe atomic initialization of BuffetRotationConfig
async function getOrCreateRotationConfig() {
  return prisma.buffetRotationConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      anchorMondayDate: getMondayUtcFromHelsinkiDate(new Date()),
    },
  });
}

// ==========================================
// PUBLIC: GET /api/menu/buffet-sets/current
// Supports ?weekOffset=0 (this week), ?weekOffset=1 (next week), etc.
// ==========================================
export const getCurrentPublicBuffet = async (req, res) => {
  try {
    const weekOffset = parseInt(req.query.weekOffset || "0", 10) || 0;
    const targetDate = new Date();
    targetDate.setUTCDate(targetDate.getUTCDate() + weekOffset * 7);

    const [config, rotatingSets, weekendSpecial] = await Promise.all([
      getOrCreateRotationConfig(),
      prisma.buffetSet.findMany({
        where: { type: "ROTATING", isActive: true },
        orderBy: [{ rotationOrder: "asc" }, { createdAt: "asc" }],
        include: {
          dishes: { where: { deletedAt: null } },
        },
      }),
      prisma.buffetSet.findFirst({
        where: { type: "WEEKEND_SPECIAL", isActive: true },
        orderBy: { updatedAt: "desc" },
        include: {
          dishes: { where: { deletedAt: null } },
        },
      }),
    ]);

    const { activeSet, isoWeek, targetMonday } = resolveActiveRotatingSet(
      rotatingSets,
      config.anchorMondayDate,
      targetDate,
    );

    const saturdayDate = new Date(targetMonday);
    saturdayDate.setUTCDate(targetMonday.getUTCDate() + 5);

    const sundayDate = new Date(targetMonday);
    sundayDate.setUTCDate(targetMonday.getUTCDate() + 6);

    res.status(200).json({
      success: true,
      meta: {
        isoWeek,
        weekStartMonday: targetMonday.toISOString(),
        weekEndSaturday: saturdayDate.toISOString(),
        sundayDate: sundayDate.toISOString(),
        totalRotatingSets: rotatingSets.length,
      },
      data: {
        // Applies to the whole week (Monday - Saturday)
        weekdaySet: activeSet ? formatSet(activeSet) : null,
        // Applies to Sunday only
        weekendSpecial: weekendSpecial ? formatSet(weekendSpecial) : null,
      },
    });
  } catch (error) {
    console.error("getCurrentPublicBuffet Error:", error);
    res.status(500).json({ error: "Failed to load current buffet schedule." });
  }
};

// ==========================================
// ADMIN: GET /api/menu/buffet-sets/admin
// ==========================================
export const getAdminBuffetSets = async (req, res) => {
  try {
    const [config, sets] = await Promise.all([
      getOrCreateRotationConfig(),
      prisma.buffetSet.findMany({
        orderBy: [
          { type: "asc" },
          { rotationOrder: "asc" },
          { createdAt: "asc" },
        ],
        include: {
          dishes: { where: { deletedAt: null } },
        },
      }),
    ]);

    const activeRotating = sets.filter(
      (s) => s.type === "ROTATING" && s.isActive,
    );
    const currentResolution = resolveActiveRotatingSet(
      activeRotating,
      config.anchorMondayDate,
      new Date(),
    );

    const anchorMonday = getMondayUtcFromHelsinkiDate(
      new Date(config.anchorMondayDate),
    );

    res.status(200).json({
      success: true,
      config: {
        anchorMondayDate: anchorMonday.toISOString(),
        anchorIsoWeek: getIsoWeekNumber(anchorMonday),
        currentIsoWeek: currentResolution.isoWeek,
        activeRotatingSetId: currentResolution.activeSet?.id || null,
      },
      data: sets.map(formatSet),
    });
  } catch (error) {
    console.error("getAdminBuffetSets Error:", error);
    res.status(500).json({ error: "Failed to load buffet sets." });
  }
};

// ==========================================
// ADMIN: GET /api/menu/buffet-sets/trash
// ==========================================
export const getTrashedBuffetSets = async (req, res) => {
  try {
    const trashed = await basePrisma.buffetSet.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        dishes: { where: { deletedAt: null } },
      },
    });

    res.status(200).json({
      success: true,
      data: trashed.map(formatSet),
    });
  } catch (error) {
    console.error("getTrashedBuffetSets Error:", error);
    res.status(500).json({ error: "Failed to load deleted buffet sets." });
  }
};

// ==========================================
// ADMIN: PUT /api/menu/buffet-sets/config
// ==========================================
export const updateRotationConfig = async (req, res) => {
  try {
    const { anchorMondayDate } = req.body;
    if (!anchorMondayDate) {
      return res.status(400).json({ error: "anchorMondayDate is required." });
    }

    const normalizedMonday = getMondayUtcFromHelsinkiDate(
      new Date(anchorMondayDate),
    );

    const updated = await prisma.buffetRotationConfig.upsert({
      where: { id: "default" },
      update: { anchorMondayDate: normalizedMonday },
      create: { id: "default", anchorMondayDate: normalizedMonday },
    });

    res.status(200).json({
      success: true,
      data: {
        anchorMondayDate: updated.anchorMondayDate.toISOString(),
        anchorIsoWeek: getIsoWeekNumber(updated.anchorMondayDate),
      },
    });
  } catch (error) {
    console.error("updateRotationConfig Error:", error);
    res.status(500).json({ error: "Failed to update rotation start week." });
  }
};

// ==========================================
// ADMIN: POST /api/menu/buffet-sets
// ==========================================
export const createBuffetSet = async (req, res) => {
  try {
    const {
      type = "ROTATING",
      nameEn,
      nameFi,
      rotationOrder = 1,
      isActive = true,
      dishIds = [],
    } = req.body;

    if (!nameEn?.trim() || !nameFi?.trim()) {
      return res
        .status(400)
        .json({ error: "Both English and Finnish set names are required." });
    }

    const created = await prisma.buffetSet.create({
      data: {
        type,
        nameEn: nameEn.trim(),
        nameFi: nameFi.trim(),
        rotationOrder: Number(rotationOrder) || 1,
        isActive: Boolean(isActive),
        dishes: {
          connect: (Array.isArray(dishIds) ? dishIds : []).map((id) => ({
            id,
          })),
        },
      },
      include: {
        dishes: { where: { deletedAt: null } },
      },
    });

    res.status(201).json({ success: true, data: formatSet(created) });
  } catch (error) {
    console.error("createBuffetSet Error:", error);
    res.status(500).json({ error: "Failed to create buffet set." });
  }
};

// ==========================================
// ADMIN: PUT /api/menu/buffet-sets/:id
// ==========================================
export const updateBuffetSet = async (req, res) => {
  try {
    const { id } = req.params;
    const { nameEn, nameFi, rotationOrder, isActive, dishIds } = req.body;

    const updated = await prisma.buffetSet.update({
      where: { id },
      data: {
        ...(nameEn !== undefined && { nameEn: nameEn.trim() }),
        ...(nameFi !== undefined && { nameFi: nameFi.trim() }),
        ...(rotationOrder !== undefined && {
          rotationOrder: Number(rotationOrder) || 1,
        }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
        ...(Array.isArray(dishIds) && {
          dishes: {
            set: dishIds.map((dishId) => ({ id: dishId })),
          },
        }),
      },
      include: {
        dishes: { where: { deletedAt: null } },
      },
    });

    res.status(200).json({ success: true, data: formatSet(updated) });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Buffet set not found." });
    }
    console.error("updateBuffetSet Error:", error);
    res.status(500).json({ error: "Failed to update buffet set." });
  }
};

// ==========================================
// ADMIN: DELETE /api/menu/buffet-sets/:id (Soft delete)
// ==========================================
export const deleteBuffetSet = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.buffetSet.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Buffet set not found." });
    }

    await basePrisma.buffetSet.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: req.user?.id || null,
      },
    });

    res
      .status(200)
      .json({ success: true, message: "Buffet set moved to trash." });
  } catch (error) {
    console.error("deleteBuffetSet Error:", error);
    res.status(500).json({ error: "Failed to delete buffet set." });
  }
};

// ==========================================
// ADMIN: PATCH /api/menu/buffet-sets/:id/restore
// ==========================================
export const restoreBuffetSet = async (req, res) => {
  try {
    const { id } = req.params;

    const restored = await basePrisma.buffetSet.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
      },
      include: {
        dishes: { where: { deletedAt: null } },
      },
    });

    res.status(200).json({ success: true, data: formatSet(restored) });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Deleted buffet set not found." });
    }
    console.error("restoreBuffetSet Error:", error);
    res.status(500).json({ error: "Failed to restore buffet set." });
  }
};
