import { Hono } from "hono";
import { HonoEnv } from "../types";

export const healthRouter = new Hono<HonoEnv>();

healthRouter.get("/api/health", (c) => {
  return c.json({
    status: "ok",
    edge: "Cloudflare Workers + D1 + R2 Multi-Tenant Active (Hono)",
    d1Rest: true,
  });
});
