import prisma, { basePrisma } from "../config/db.js";
import {
  checkChefPickLimit,
  parseChefPickFields,
} from "../utils/chefPickFields.js";
import { parseServingFields } from "../utils/servingFields.js";

// Helper: resolves categoryId + synced bilingual names from MenuCategory
async function resolveCategoryData({ categoryId, categoryEn, categoryFi }) {
  if (categoryId) {
    const cat = await prisma.menuCategory.findUnique({
      where: { id: categoryId },
    });
    if (cat) {
      return {
        categoryId: cat.id,
        categoryEn: cat.nameEn,
        categoryFi: cat.nameFi,
      };
    }
  }
  return {
    categoryId: categoryId || null,
    ...(categoryEn !== undefined && { categoryEn }),
    ...(categoryFi !== undefined && { categoryFi }),
  };
}

// ==========================================
// REGULAR MENU (Bilingual A La Carte)
// ==========================================

export const getRegularMenu = async (req, res) => {
  try {
    const menu = await prisma.regularMenu.findMany({
      orderBy: { categoryEn: "asc" },
    });
    res.status(200).json({ success: true, data: menu });
  } catch (error) {
    console.error("Get Regular Menu Error:", error);
    res.status(500).json({ error: "Failed to fetch menu" });
  }
};

export const getTrashedRegularMenu = async (req, res) => {
  try {
    const trashed = await basePrisma.regularMenu.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
    });
    res.status(200).json({ success: true, data: trashed });
  } catch (error) {
    console.error("Get Trashed Regular Menu Error:", error);
    res.status(500).json({ error: "Failed to fetch deleted dishes" });
  }
};

export const createRegularItem = async (req, res) => {
  try {
    const {
      categoryId,
      categoryFi,
      categoryEn,
      nameFi,
      nameEn,
      preparationFi,
      preparationEn,
      storyFi,
      storyEn,
      price,
      imageUrl,
    } = req.body;

    const serving = parseServingFields(req.body);
    const chef = parseChefPickFields(req.body);
    const errors = { ...(serving.errors || {}), ...(chef.errors || {}) };
    if (Object.keys(errors).length) {
      return res.status(400).json({
        success: false,
        message: "Invalid serving information.",
        errors,
      });
    }

    const limitError = await checkChefPickLimit(prisma, {
      isChefPick: chef.data.isChefPick,
    });
    if (limitError) {
      return res.status(400).json({ success: false, message: limitError });
    }

    const categoryFields = await resolveCategoryData({
      categoryId,
      categoryEn,
      categoryFi,
    });

    const newItem = await prisma.regularMenu.create({
      data: {
        ...categoryFields,
        nameFi,
        nameEn,
        preparationFi,
        preparationEn,
        storyFi: storyFi || null,
        storyEn: storyEn || null,
        price: parseFloat(price),
        imageUrl: imageUrl || "",
        ...serving.data,
        ...chef.data,
      },
    });

    res.status(201).json({ success: true, data: newItem });
  } catch (error) {
    console.error("Create Dish Error:", error);
    res.status(500).json({ error: "Failed to create item" });
  }
};

export const updateRegularItem = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      categoryId,
      categoryFi,
      categoryEn,
      nameFi,
      nameEn,
      preparationFi,
      preparationEn,
      storyFi,
      storyEn,
      price,
      imageUrl,
    } = req.body;

    const serving = parseServingFields(req.body);
    const chef = parseChefPickFields(req.body);
    const errors = { ...(serving.errors || {}), ...(chef.errors || {}) };
    if (Object.keys(errors).length) {
      return res.status(400).json({
        success: false,
        message: "Invalid serving information.",
        errors,
      });
    }

    const limitError = await checkChefPickLimit(prisma, {
      id,
      isChefPick: chef.data.isChefPick,
    });
    if (limitError) {
      return res.status(400).json({ success: false, message: limitError });
    }

    const categoryFields =
      categoryId !== undefined ||
      categoryEn !== undefined ||
      categoryFi !== undefined
        ? await resolveCategoryData({ categoryId, categoryEn, categoryFi })
        : {};

    const updatedItem = await prisma.regularMenu.update({
      where: { id },
      data: {
        ...categoryFields,
        ...(nameFi !== undefined && { nameFi }),
        ...(nameEn !== undefined && { nameEn }),
        ...(preparationFi !== undefined && { preparationFi }),
        ...(preparationEn !== undefined && { preparationEn }),
        ...(storyFi !== undefined && { storyFi: storyFi || null }),
        ...(storyEn !== undefined && { storyEn: storyEn || null }),
        ...(price !== undefined && { price: parseFloat(price) }),
        ...(imageUrl !== undefined && { imageUrl }),
        ...serving.data,
        ...chef.data,
      },
    });

    res.status(200).json({ success: true, data: updatedItem });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Dish not found" });
    }
    console.error("Update Dish Error:", error);
    res.status(500).json({ error: "Failed to update item" });
  }
};

export const deleteRegularItem = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.regularMenu.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Item not found" });
    }

    await basePrisma.regularMenu.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: req.user?.id || null,
        // Release Chef's Pick slot so soft-deleted dishes never block active picks
        isChefPick: false,
        chefPickOrder: null,
      },
    });

    res.status(200).json({ success: true, message: "Item moved to trash" });
  } catch (error) {
    console.error("Delete Dish Error:", error);
    res.status(500).json({ error: "Failed to delete item" });
  }
};

export const restoreRegularItem = async (req, res) => {
  try {
    const { id } = req.params;

    const trashed = await basePrisma.regularMenu.findUnique({ where: { id } });
    if (!trashed || !trashed.deletedAt) {
      return res.status(404).json({ error: "Deleted dish not found" });
    }

    // If its original category was soft-deleted, clear categoryId so the relation stays valid
    let validCategoryId = trashed.categoryId;
    if (validCategoryId) {
      const activeCat = await prisma.menuCategory.findUnique({
        where: { id: validCategoryId },
      });
      if (!activeCat) validCategoryId = null;
    }

    const restored = await basePrisma.regularMenu.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
        categoryId: validCategoryId,
      },
    });

    res.status(200).json({ success: true, data: restored });
  } catch (error) {
    console.error("Restore Dish Error:", error);
    res.status(500).json({ error: "Failed to restore item" });
  }
};

// ==========================================
// BUFFET MENU SYSTEM
// ==========================================

export const getBuffetScheduleAdmin = async (req, res) => {
  try {
    const schedule = await prisma.buffetMenu.findMany({
      include: { dishes: { where: { deletedAt: null } } },
      orderBy: { date: "asc" },
    });
    res.status(200).json({ success: true, data: schedule });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch buffet schedule" });
  }
};

export const getBuffetSchedule = async (req, res) => {
  try {
    const now = new Date();

    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 7);

    const schedule = await prisma.buffetMenu.findMany({
      where: {
        date: {
          gte: startOfWeek,
          lt: endOfWeek,
        },
      },
      include: {
        dishes: { where: { deletedAt: null } },
      },
      orderBy: {
        date: "asc",
      },
    });

    res.status(200).json({
      success: true,
      data: schedule,
    });
  } catch (error) {
    console.error("Failed to fetch buffet schedule:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch buffet schedule",
    });
  }
};

export const assignBuffetMenu = async (req, res) => {
  try {
    const { date, weekday, dishIds } = req.body;
    const targetDate = new Date(date);
    const dishConnections = (dishIds || []).map((id) => ({ id }));

    const existingMenu = await prisma.buffetMenu.findFirst({
      where: { date: targetDate },
    });

    let savedMenu;
    if (existingMenu) {
      savedMenu = await prisma.buffetMenu.update({
        where: { id: existingMenu.id },
        data: {
          weekday,
          dishes: {
            set: dishConnections,
          },
        },
        include: { dishes: { where: { deletedAt: null } } },
      });
    } else {
      savedMenu = await prisma.buffetMenu.create({
        data: {
          date: targetDate,
          weekday,
          dishes: {
            connect: dishConnections,
          },
        },
        include: { dishes: { where: { deletedAt: null } } },
      });
    }

    res.status(200).json({ success: true, data: savedMenu });
  } catch (error) {
    console.error("Assign Buffet Error:", error);
    res.status(500).json({ error: "Failed to assign buffet" });
  }
};

export const deleteBuffetMenu = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.buffetMenu.delete({ where: { id } });
    res
      .status(200)
      .json({ success: true, message: "Scheduled buffet deleted" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete buffet" });
  }
};
