import { Hono } from "hono";
import { HonoEnv } from "../types";

export const healthRouter = new Hono<HonoEnv>();

const healthHandler = (c: any) => {
  return c.json({
    status: "ok",
    edge: "Cloudflare Workers + D1 + R2 Multi-Tenant Active (Hono)",
    d1Rest: true,
  });
};

healthRouter.get("/api/health", healthHandler);
healthRouter.get("/health", healthHandler);
