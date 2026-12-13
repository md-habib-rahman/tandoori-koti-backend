import express from "express";
// import cors from "cors";
import authRoutes from "./src/routes/authRoutes.js";
import uploadRoutes from "./src/routes/uploadRoutes.js";
import menuRoutes from "./src/routes/menuRoutes.js";
import contactRoutes from "./src/routes/contactRoutes.js";
import reservationRoutes from "./src/routes/reservationRoutes.js";
import cors from "cors";
import { startBuffetCleanupCron } from "./src/jobs/cleanupBuffet.js";
import deliveryRoutes from "./src/routes/deliveryRoutes.js";
import { publicHeroRoutes, adminHeroRoutes } from "./src/routes/heroRoutes.js";
import { instagramRouter, reviewRouter } from "./src/routes/reviewRoutes.js";
import settingsRoutes from "./src/routes/settingsRoutes.js";
import userRoutes from "./src/routes/userRoutes.js";
import showcaseRoutes from "./src/routes/menuShowcaseRoutes.js";
import featuredMenuRoutes from "./src/routes/featuredMenuRoutes.js";
import menuCategoryRoutes from "./src/routes/menuCategoryRoutes.js";
import buffetSetRoutes from "./src/routes/buffetSetRoutes.js";

const app = express();
//clean up buffet menu
// startBuffetCleanupCron();

app.use(
  cors({
    origin: [
      "https://tandoori-koti-frontend.vercel.app",
      "https://tandoorikoti.fi",
      "https://staff.tandoorikoti.fi",
      "http://localhost:3001",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ],
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "Tandoori Koti API is running" });
});

// Attach the authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/menu", menuRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/delivery", deliveryRoutes);
app.use("/api/hero", publicHeroRoutes);
app.use("/api/admin/hero", adminHeroRoutes);
app.use("/api/reviews", reviewRouter);
app.use("/api/instagram", instagramRouter);
app.use("/api/settings", settingsRoutes);
app.use("/api/users", userRoutes);
app.use("/api/menu/showcase", showcaseRoutes);
app.use("/api/menu/featured", featuredMenuRoutes);
app.use("/api/menu/categories", menuCategoryRoutes);
app.use("/api/menu/buffet-sets", buffetSetRoutes);

app.get("/", (req, res) => {
  res.json({
    status: "ok",
    message: "Welcome to the Tandoori Koti API",
    timestamp: new Date(),
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;
