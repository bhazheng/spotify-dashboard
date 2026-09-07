import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { Env, HonoEnv } from "./types";
import { resolveUser } from "./middleware/user";
import { healthRouter } from "./routes/health";
import { queryRouter } from "./routes/query";
import { restRouter } from "./routes/rest";
import { vaultRouter } from "./routes/vault";

export type { Env };

const app = new Hono<HonoEnv>();

// 1. Global Logger Middleware
app.use("*", logger());

// 2. Global CORS Middleware
app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "X-User-Id",
      "X-Secret-Key",
      "X-D1-Secret",
    ],
    maxAge: 86400,
  })
);

// 3. User ID Resolution
app.use("*", resolveUser);

// 4. Mount Sub-Routers
app.route("/", healthRouter);
app.route("/", queryRouter);
app.route("/", restRouter);
app.route("/", vaultRouter);

// 5. Global Error Handling
app.onError((err, c) => {
  console.error("[Worker Error]:", err);
  if (err.message?.includes("no such table")) {
    return c.json(
      {
        error:
          "Database not initialized. Please run 'pnpm run init:d1' in your terminal first.",
      },
      400
    );
  }
  return c.json({ error: err.message || "Internal Server Error" }, 500);
});

// 6. Global Not Found Handler
app.notFound((c) => {
  return c.text("Not Found", 404);
});

export default app;
