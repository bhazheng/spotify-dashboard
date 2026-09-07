import { MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";
import { auth } from "@/server/auth";

export const userMiddleware: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const queryUserId = c.req.query("userId");
  const headerUserId = c.req.header("X-User-Id");

  let session: any = null;
  try {
    session = await auth();
  } catch {}

  const sessionUserId = (session?.user as any)?.id || session?.user?.email;
  const userId = headerUserId || queryUserId || sessionUserId || "default-user";

  const headerAuth = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
  const accessToken = session?.accessToken || headerAuth || undefined;

  c.set("userId", userId);
  c.set("accessToken", accessToken);
  c.set("session", session);

  await next();
};
