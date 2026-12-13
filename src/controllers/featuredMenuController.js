import prisma, { basePrisma } from "../config/db.js";

const itemInclude = {
  orderBy: { sortOrder: "asc" },
  include: {
    regularMenu: {
      where: { deletedAt: null },
      select: {
        id: true,
        imageUrl: true,
        storyEn: true,
        storyFi: true,
        servings: true,
        portionLabelEn: true,
        portionLabelFi: true,
      },
    },
  },
};

const formatCategory = (cat) => ({
  id: cat.id,
  slug: cat.slug,
  sortOrder: cat.sortOrder,
  isActive: cat.isActive,
  name: { en: cat.nameEn, fi: cat.nameFi },
  deletedAt: cat.deletedAt || null,
  items: (cat.items || []).map((item) => ({
    id: item.id,
    regularMenuId: item.regularMenuId || null,
    name: { en: item.nameEn, fi: item.nameFi },
    desc: { en: item.descEn, fi: item.descFi },
    price: Number(item.price),
    featured: item.featured,
    sortOrder: item.sortOrder,
    imageUrl: item.regularMenu?.imageUrl || null,
    storyEn: item.regularMenu?.storyEn || null,
    storyFi: item.regularMenu?.storyFi || null,
    servings: item.regularMenu?.servings ?? null,
    portionLabelEn: item.regularMenu?.portionLabelEn || null,
    portionLabelFi: item.regularMenu?.portionLabelFi || null,
  })),
});

// PUBLIC: GET /api/menu/featured
export const getPublicFeaturedMenu = async (req, res) => {
  try {
    const categories = await prisma.featuredMenuCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        items: itemInclude,
      },
    });

    res.status(200).json({
      success: true,
      data: categories.map(formatCategory),
    });
  } catch (error) {
    console.error("getPublicFeaturedMenu Error:", error);
    res.status(500).json({ error: "Failed to load featured menu." });
  }
};

// ADMIN: GET /api/menu/featured/admin
export const getAdminFeaturedMenu = async (req, res) => {
  try {
    const categories = await prisma.featuredMenuCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        items: itemInclude,
      },
    });

    res.status(200).json({
      success: true,
      data: categories.map(formatCategory),
    });
  } catch (error) {
    console.error("getAdminFeaturedMenu Error:", error);
    res.status(500).json({ error: "Failed to load admin featured menu." });
  }
};

// ADMIN: GET /api/menu/featured/trash
export const getTrashedFeaturedMenu = async (req, res) => {
  try {
    const trashed = await basePrisma.featuredMenuCategory.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        items: itemInclude,
      },
    });

    res.status(200).json({
      success: true,
      data: trashed.map(formatCategory),
    });
  } catch (error) {
    console.error("getTrashedFeaturedMenu Error:", error);
    res.status(500).json({ error: "Failed to load deleted featured panels." });
  }
};

// ADMIN: POST /api/menu/featured
export const createFeaturedCategory = async (req, res) => {
  try {
    const {
      slug,
      nameEn,
      nameFi,
      sortOrder = 0,
      isActive = true,
      items = [],
    } = req.body;

    if (!slug || !nameEn || !nameFi) {
      return res.status(400).json({
        error: "slug, nameEn, and nameFi are required.",
      });
    }

    const created = await prisma.featuredMenuCategory.create({
      data: {
        slug: slug.trim().toLowerCase(),
        nameEn,
        nameFi,
        sortOrder: Number(sortOrder),
        isActive: Boolean(isActive),
        items: {
          create: items.map((item, idx) => ({
            regularMenuId: item.regularMenuId || null,
            nameEn: item.nameEn,
            nameFi: item.nameFi,
            descEn: item.descEn || "",
            descFi: item.descFi || "",
            price: Number(item.price) || 0,
            featured: Boolean(item.featured),
            sortOrder: item.sortOrder ?? idx + 1,
          })),
        },
      },
      include: { items: itemInclude },
    });

    res.status(201).json({ success: true, data: formatCategory(created) });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        error: "An active featured category with this slug already exists.",
      });
    }
    console.error("createFeaturedCategory Error:", error);
    res.status(500).json({ error: "Failed to create featured category." });
  }
};

// ADMIN: PUT /api/menu/featured/:id
export const updateFeaturedCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { slug, nameEn, nameFi, sortOrder, isActive, items } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      if (Array.isArray(items)) {
        await tx.featuredMenuItem.deleteMany({ where: { categoryId: id } });
      }

      return tx.featuredMenuCategory.update({
        where: { id },
        data: {
          ...(slug !== undefined && { slug: slug.trim().toLowerCase() }),
          ...(nameEn !== undefined && { nameEn }),
          ...(nameFi !== undefined && { nameFi }),
          ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
          ...(isActive !== undefined && { isActive: Boolean(isActive) }),
          ...(Array.isArray(items) && {
            items: {
              create: items.map((item, idx) => ({
                regularMenuId: item.regularMenuId || null,
                nameEn: item.nameEn,
                nameFi: item.nameFi,
                descEn: item.descEn || "",
                descFi: item.descFi || "",
                price: Number(item.price) || 0,
                featured: Boolean(item.featured),
                sortOrder: item.sortOrder ?? idx + 1,
              })),
            },
          }),
        },
        include: { items: itemInclude },
      });
    });

    res.status(200).json({ success: true, data: formatCategory(updated) });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Featured category not found." });
    }
    if (error.code === "P2002") {
      return res.status(409).json({
        error: "Another active featured category already uses this slug.",
      });
    }
    console.error("updateFeaturedCategory Error:", error);
    res.status(500).json({ error: "Failed to update featured category." });
  }
};

// ADMIN: DELETE /api/menu/featured/:id (Soft delete with audit trail)
export const deleteFeaturedCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.featuredMenuCategory.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({ error: "Featured category not found." });
    }

    await basePrisma.featuredMenuCategory.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: req.user?.id || null,
      },
    });

    res
      .status(200)
      .json({ success: true, message: "Featured category moved to trash." });
  } catch (error) {
    console.error("deleteFeaturedCategory Error:", error);
    res.status(500).json({ error: "Failed to delete featured category." });
  }
};

// ADMIN: PATCH /api/menu/featured/:id/restore
export const restoreFeaturedCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const restored = await basePrisma.featuredMenuCategory.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
      },
      include: { items: itemInclude },
    });

    res.status(200).json({ success: true, data: formatCategory(restored) });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        error:
          "Cannot restore: an active featured panel with this slug already exists.",
      });
    }
    if (error.code === "P2025") {
      return res
        .status(404)
        .json({ error: "Deleted featured panel not found." });
    }
    console.error("restoreFeaturedCategory Error:", error);
    res.status(500).json({ error: "Failed to restore featured category." });
  }
};