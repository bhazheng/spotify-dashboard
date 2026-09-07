import { MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";

export const secretAuth: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const expectedSecret =
    c.env.D1_REST_SECRET ||
    c.env.AUTH_SECRET ||
    process.env.D1_REST_SECRET ||
    process.env.AUTH_SECRET;

  const providedSecret =
    c.req.header("X-Secret-Key") ||
    c.req.header("X-D1-Secret") ||
    c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");

  if (expectedSecret && providedSecret !== expectedSecret) {
    return c.json({ error: "Unauthorized: Invalid D1 Secret Key" }, 401);
  }

  await next();
};
