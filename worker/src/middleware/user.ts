import { MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";

export const resolveUser: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const userId =
    c.req.header("X-User-Id") ||
    c.req.query("userId") ||
    "default-user";

  c.set("userId", userId);
  await next();
};
