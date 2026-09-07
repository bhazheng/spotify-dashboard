import { MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";
import { auth } from "@/server/auth";

export const userMiddleware: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const queryUserId = c.req.query("userId");
  const headerUserId = c.req.header("X-User-Id");
  const headerAuth = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");

  let userId = headerUserId || queryUserId;
  let accessToken = headerAuth;
  let session: any = null;

  // Only call NextAuth JWT decrypt if user identity is not already provided in request headers/query
  if (!userId || !accessToken) {
    try {
      session = await auth();
      if (session) {
        userId = userId || (session.user as any)?.id || session.user?.email;
        accessToken = accessToken || session.accessToken;
      }
    } catch {}
  }

  userId = userId || "default-user";

  c.set("userId", userId);
  c.set("accessToken", accessToken);
  c.set("session", session);

  await next();
};
