import prisma, { basePrisma } from "../config/db.js";

const toSlug = (text) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// PUBLIC: GET /api/menu/categories
export const getPublicCategories = async (req, res) => {
  try {
    const categories = await prisma.menuCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        _count: { select: { dishes: { where: { deletedAt: null } } } },
      },
    });

    res.status(200).json({
      success: true,
      data: categories.map((c) => ({
        id: c.id,
        slug: c.slug,
        nameEn: c.nameEn,
        nameFi: c.nameFi,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
        dishCount: c._count.dishes,
      })),
    });
  } catch (error) {
    console.error("getPublicCategories Error:", error);
    res.status(500).json({ error: "Failed to load menu categories." });
  }
};

// ADMIN: GET /api/menu/categories/admin
export const getAdminCategories = async (req, res) => {
  try {
    const categories = await prisma.menuCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        _count: { select: { dishes: { where: { deletedAt: null } } } },
      },
    });

    res.status(200).json({
      success: true,
      data: categories.map((c) => ({
        id: c.id,
        slug: c.slug,
        nameEn: c.nameEn,
        nameFi: c.nameFi,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
        dishCount: c._count.dishes,
        createdAt: c.createdAt,
      })),
    });
  } catch (error) {
    console.error("getAdminCategories Error:", error);
    res.status(500).json({ error: "Failed to load categories." });
  }
};

// ADMIN: GET /api/menu/categories/trash
export const getTrashedCategories = async (req, res) => {
  try {
    const trashed = await basePrisma.menuCategory.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
    });

    res.status(200).json({ success: true, data: trashed });
  } catch (error) {
    console.error("getTrashedCategories Error:", error);
    res.status(500).json({ error: "Failed to load deleted categories." });
  }
};

// ADMIN: POST /api/menu/categories
export const createMenuCategory = async (req, res) => {
  try {
    const { nameEn, nameFi, slug, sortOrder = 0, isActive = true } = req.body;

    if (!nameEn?.trim() || !nameFi?.trim()) {
      return res.status(400).json({
        error: "Both English and Finnish category names are required.",
      });
    }

    const finalSlug =
      (slug?.trim() ? toSlug(slug) : toSlug(nameEn)) || `cat-${Date.now()}`;

    const created = await prisma.menuCategory.create({
      data: {
        slug: finalSlug,
        nameEn: nameEn.trim(),
        nameFi: nameFi.trim(),
        sortOrder: Number(sortOrder) || 0,
        isActive: Boolean(isActive),
      },
      include: {
        _count: { select: { dishes: { where: { deletedAt: null } } } },
      },
    });

    res.status(201).json({
      success: true,
      data: { ...created, dishCount: created._count.dishes },
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "A category with this name or slug already exists." });
    }
    console.error("createMenuCategory Error:", error);
    res.status(500).json({ error: "Failed to create category." });
  }
};

// ADMIN: PUT /api/menu/categories/:id
export const updateMenuCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { nameEn, nameFi, slug, sortOrder, isActive } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const category = await tx.menuCategory.update({
        where: { id },
        data: {
          ...(slug !== undefined && slug.trim() && { slug: toSlug(slug) }),
          ...(nameEn !== undefined && { nameEn: nameEn.trim() }),
          ...(nameFi !== undefined && { nameFi: nameFi.trim() }),
          ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
          ...(isActive !== undefined && { isActive: Boolean(isActive) }),
        },
        include: {
          _count: { select: { dishes: { where: { deletedAt: null } } } },
        },
      });

      if (nameEn !== undefined || nameFi !== undefined) {
        await tx.regularMenu.updateMany({
          where: { categoryId: id, deletedAt: null },
          data: {
            categoryEn: category.nameEn,
            categoryFi: category.nameFi,
          },
        });
      }

      return category;
    });

    res.status(200).json({
      success: true,
      data: { ...updated, dishCount: updated._count.dishes },
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Category not found." });
    }
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "Another category already uses that name or slug." });
    }
    console.error("updateMenuCategory Error:", error);
    res.status(500).json({ error: "Failed to update category." });
  }
};

// ADMIN: DELETE /api/menu/categories/:id (Soft delete with audit trail)
export const deleteMenuCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.menuCategory.findUnique({
      where: { id },
      include: {
        _count: { select: { dishes: { where: { deletedAt: null } } } },
      },
    });

    if (!existing) {
      return res.status(404).json({ error: "Category not found." });
    }

    if (existing._count.dishes > 0) {
      return res.status(400).json({
        error: `Cannot delete "${existing.nameEn}" because ${existing._count.dishes} active dish(es) are assigned to it.`,
      });
    }

    await basePrisma.menuCategory.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: req.user?.id || null,
      },
    });

    res
      .status(200)
      .json({ success: true, message: "Category moved to trash." });
  } catch (error) {
    console.error("deleteMenuCategory Error:", error);
    res.status(500).json({ error: "Failed to delete category." });
  }
};

// ADMIN: PATCH /api/menu/categories/:id/restore
export const restoreMenuCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const restored = await basePrisma.menuCategory.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
      },
    });

    res.status(200).json({ success: true, data: restored });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        error:
          "Cannot restore: an active category with the same name or slug already exists.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Deleted category not found." });
    }
    console.error("restoreMenuCategory Error:", error);
    res.status(500).json({ error: "Failed to restore category." });
  }
};
