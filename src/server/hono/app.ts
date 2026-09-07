import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { HonoEnv } from "./types";
import { vaultRouter } from "./routes/vault";
import { spotifyRouter } from "./routes/spotify";
import { d1Router } from "./routes/d1";

export const app = new Hono<HonoEnv>();

// 1. Logger
app.use("*", logger());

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

// 3. Mount Sub-Routers
app.get("/api/health", (c) => {
  return c.json({
    status: "ok",
    framework: "Hono.js",
    edge: "Cloudflare Workers + OpenNext Active",
  });
});
app.route("/", vaultRouter);
app.route("/", spotifyRouter);
app.route("/", d1Router);

// 4. Global Error Handling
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

// 5. Global 404
app.notFound((c) => {
  return c.json({ error: "Endpoint Not Found", path: c.req.path }, 404);
});

export default app;
