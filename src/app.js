import express from "express";
import helmet from "helmet";
import cors from "cors";
import sellersRoutes from "./routes/sellers.routes.js";
import productsRoutes from "./routes/products.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import addressesRoutes from "./routes/addresses.routes.js";
import ordersRoutes from "./routes/orders.routes.js";
import checkoutRoutes from "./routes/checkout.routes.js";
import checkoutWebhookRoutes from "./routes/checkout.webhook.routes.js";
import productImagesRoutes from "./routes/productImages.routes.js";
import adminRoutes from "./routes/admin.routes.js";

import healthRoutes from "./routes/health.routes.js";
import usersRoutes from "./routes/users.routes.js";
import categoriesRoutes from "./routes/categories.routes.js";

import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

import { apiLimiter } from "./middleware/rateLimit.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      const allowedOrigins = (
        process.env.FRONTEND_URLS ||
        process.env.FRONTEND_URL ||
        "http://localhost:3000"
      )
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);

      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
  }),
);
app.use("/api/checkout/webhook", checkoutWebhookRoutes);
app.use("/api", apiLimiter);
app.use(express.json({ limit: "1mb" }));

app.use("/api/cart", cartRoutes);
app.use("/api/health", healthRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/sellers", sellersRoutes);
app.use("/api/checkout", checkoutRoutes);
app.use("/api/addresses", addressesRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/products", productImagesRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
