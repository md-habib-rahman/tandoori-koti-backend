// import "dotenv/config";
// import { PrismaClient } from "../../generated/prisma/client.js";
// import { PrismaPg } from "@prisma/adapter-pg";

// const adapter = new PrismaPg({
//   connectionString: process.env.DATABASE_URL,
// });

// const prisma = new PrismaClient({
//   adapter,
// });

// export default prisma;

import "dotenv/config";
import { PrismaClient } from "../../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

// Models governed by automatic soft delete
const SOFT_DELETE_MODELS = new Set([
  "MenuCategory",
  "RegularMenu",
  "MenuShowcaseSection",
  "FeaturedMenuCategory",
]);

export const basePrisma = new PrismaClient({ adapter });

const prisma = basePrisma.$extends({
  name: "softDeleteExtension",
  query: {
    $allModels: {
      async findMany({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { deletedAt: null, ...args.where };
        }
        return query(args);
      },
      async findFirst({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { deletedAt: null, ...args.where };
        }
        return query(args);
      },
      async findUnique({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          // Convert findUnique to findFirst so deletedAt: null can be enforced safely
          return basePrisma[model].findFirst({
            ...args,
            where: { deletedAt: null, ...args.where },
          });
        }
        return query(args);
      },
      async count({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { deletedAt: null, ...args.where };
        }
        return query(args);
      },
      async delete({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          return basePrisma[model].update({
            where: args.where,
            data: { deletedAt: new Date() },
          });
        }
        return query(args);
      },
      async deleteMany({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          return basePrisma[model].updateMany({
            where: args.where,
            data: { deletedAt: new Date() },
          });
        }
        return query(args);
      },
    },
  },
});

export default prisma;
