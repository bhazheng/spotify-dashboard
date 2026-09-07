import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { HonoEnv } from "./types";
import { userMiddleware } from "./middleware/user";
import { vaultRouter } from "./routes/vault";
import { spotifyRouter } from "./routes/spotify";
import { d1Router } from "./routes/d1";

export const app = new Hono<HonoEnv>();

// 1. Logger & Security Headers
app.use("*", logger());
app.use("*", secureHeaders());

// 2. Global CORS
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

// 3. User & Session Resolution Middleware
app.use("*", userMiddleware);

// 4. Health Check
const healthHandler = (c: any) =>
  c.json({
    status: "ok",
    framework: "Hono.js v4",
    edge: "Cloudflare Workers + OpenNext Active",
    timestamp: new Date().toISOString(),
  });

app.get("/api/health", healthHandler);
app.get("/health", healthHandler);

// 5. Mount Sub-Routers
app.route("/api/vault", vaultRouter);
app.route("/vault", vaultRouter);

app.route("/api/spotify", spotifyRouter);
app.route("/spotify", spotifyRouter);

app.route("/", d1Router);

// 6. Global Error Handling
app.onError((err, c) => {
  console.error("[Hono Backend Error]:", err);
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

// 7. Global 404
app.notFound((c) => {
  return c.json({ error: "Endpoint Not Found", path: c.req.path }, 404);
});

export type AppType = typeof app;
export default app;
