import prisma, { basePrisma } from "../config/db.js";

const formatSection = (section) => ({
  id: section.id,
  slug: section.slug,
  sortOrder: section.sortOrder,
  isActive: section.isActive,
  image: section.imageUrl,
  alt: { en: section.altEn, fi: section.altFi },
  tag: { en: section.tagEn, fi: section.tagFi },
  title: { en: section.titleEn, fi: section.titleFi },
  desc: { en: section.descEn, fi: section.descFi },
  deletedAt: section.deletedAt || null,
  items: (section.items || []).map((item) => ({
    id: item.id,
    name: { en: item.nameEn, fi: item.nameFi },
    desc: { en: item.descEn, fi: item.descFi },
    price: Number(item.price),
    featured: item.featured,
    sortOrder: item.sortOrder,
  })),
});

// PUBLIC: GET /api/menu/showcase
export const getPublicShowcase = async (req, res) => {
  try {
    const sections = await prisma.menuShowcaseSection.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    res.status(200).json({
      success: true,
      data: sections.map(formatSection),
    });
  } catch (error) {
    console.error("getPublicShowcase Error:", error);
    res.status(500).json({ error: "Failed to load menu showcase." });
  }
};

// ADMIN: GET /api/menu/showcase/admin
export const getAdminShowcase = async (req, res) => {
  try {
    const sections = await prisma.menuShowcaseSection.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    res.status(200).json({
      success: true,
      data: sections.map(formatSection),
    });
  } catch (error) {
    console.error("getAdminShowcase Error:", error);
    res.status(500).json({ error: "Failed to load admin showcase data." });
  }
};

// ADMIN: GET /api/menu/showcase/trash
export const getTrashedShowcase = async (req, res) => {
  try {
    const trashed = await basePrisma.menuShowcaseSection.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    res.status(200).json({
      success: true,
      data: trashed.map(formatSection),
    });
  } catch (error) {
    console.error("getTrashedShowcase Error:", error);
    res.status(500).json({ error: "Failed to load deleted showcase blocks." });
  }
};

// ADMIN: POST /api/menu/showcase
export const createShowcaseSection = async (req, res) => {
  try {
    const {
      slug,
      tagEn,
      tagFi,
      titleEn,
      titleFi,
      descEn,
      descFi,
      imageUrl,
      altEn = "",
      altFi = "",
      sortOrder = 0,
      isActive = true,
      items = [],
    } = req.body;

    if (!slug || !tagEn || !tagFi || !titleEn || !titleFi || !imageUrl) {
      return res.status(400).json({
        error:
          "slug, tagEn, tagFi, titleEn, titleFi, and imageUrl are required.",
      });
    }

    const created = await prisma.menuShowcaseSection.create({
      data: {
        slug: slug.trim().toLowerCase(),
        tagEn,
        tagFi,
        titleEn,
        titleFi,
        descEn: descEn || "",
        descFi: descFi || "",
        imageUrl,
        altEn,
        altFi,
        sortOrder: Number(sortOrder),
        isActive: Boolean(isActive),
        items: {
          create: items.map((item, idx) => ({
            nameEn: item.nameEn,
            nameFi: item.nameFi,
            descEn: item.descEn || "",
            descFi: item.descFi || "",
            price: Number(item.price),
            featured: Boolean(item.featured),
            sortOrder: item.sortOrder ?? idx + 1,
          })),
        },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });

    res.status(201).json({ success: true, data: formatSection(created) });
  } catch (error) {
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "An active showcase block with this slug already exists." });
    }
    console.error("createShowcaseSection Error:", error);
    res.status(500).json({ error: "Failed to create showcase section." });
  }
};

// ADMIN: PUT /api/menu/showcase/:id
export const updateShowcaseSection = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      slug,
      tagEn,
      tagFi,
      titleEn,
      titleFi,
      descEn,
      descFi,
      imageUrl,
      altEn,
      altFi,
      sortOrder,
      isActive,
      items,
    } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      if (Array.isArray(items)) {
        await tx.menuShowcaseItem.deleteMany({ where: { sectionId: id } });
      }

      return tx.menuShowcaseSection.update({
        where: { id },
        data: {
          ...(slug !== undefined && { slug: slug.trim().toLowerCase() }),
          ...(tagEn !== undefined && { tagEn }),
          ...(tagFi !== undefined && { tagFi }),
          ...(titleEn !== undefined && { titleEn }),
          ...(titleFi !== undefined && { titleFi }),
          ...(descEn !== undefined && { descEn }),
          ...(descFi !== undefined && { descFi }),
          ...(imageUrl !== undefined && { imageUrl }),
          ...(altEn !== undefined && { altEn }),
          ...(altFi !== undefined && { altFi }),
          ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
          ...(isActive !== undefined && { isActive: Boolean(isActive) }),
          ...(Array.isArray(items) && {
            items: {
              create: items.map((item, idx) => ({
                nameEn: item.nameEn,
                nameFi: item.nameFi,
                descEn: item.descEn || "",
                descFi: item.descFi || "",
                price: Number(item.price),
                featured: Boolean(item.featured),
                sortOrder: item.sortOrder ?? idx + 1,
              })),
            },
          }),
        },
        include: { items: { orderBy: { sortOrder: "asc" } } },
      });
    });

    res.status(200).json({ success: true, data: formatSection(updated) });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Showcase section not found." });
    }
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "Another active showcase block already uses this slug." });
    }
    console.error("updateShowcaseSection Error:", error);
    res.status(500).json({ error: "Failed to update showcase section." });
  }
};

// ADMIN: DELETE /api/menu/showcase/:id (Soft delete with audit trail)
export const deleteShowcaseSection = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.menuShowcaseSection.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({ error: "Showcase section not found." });
    }

    await basePrisma.menuShowcaseSection.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: req.user?.id || null,
      },
    });

    res
      .status(200)
      .json({ success: true, message: "Showcase block moved to trash." });
  } catch (error) {
    console.error("deleteShowcaseSection Error:", error);
    res.status(500).json({ error: "Failed to delete showcase section." });
  }
};

// ADMIN: PATCH /api/menu/showcase/:id/restore
export const restoreShowcaseSection = async (req, res) => {
  try {
    const { id } = req.params;

    const restored = await basePrisma.menuShowcaseSection.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });

    res.status(200).json({ success: true, data: formatSection(restored) });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        error:
          "Cannot restore: an active showcase block with this slug already exists.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Deleted showcase block not found." });
    }
    console.error("restoreShowcaseSection Error:", error);
    res.status(500).json({ error: "Failed to restore showcase section." });
  }
};