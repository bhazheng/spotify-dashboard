import { MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";

export const userMiddleware: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const queryUserId = c.req.query("userId");
  const headerUserId = c.req.header("X-User-Id");
  const headerAuth = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");

  let userId = headerUserId || queryUserId;
  let accessToken = headerAuth;
  let session: unknown = null;

  // Only call NextAuth JWT decrypt if user identity is not already provided in request headers/query
  if (!userId || !accessToken) {
    try {
      const authModule = await import("@/server/auth");
      if (typeof authModule.auth === "function") {
        const resolvedSession = await authModule.auth();
        if (resolvedSession) {
          session = resolvedSession;
          const userObj = resolvedSession.user as Record<string, unknown> | undefined;
          userId = userId || (userObj?.id as string) || resolvedSession.user?.email || undefined;
          accessToken = accessToken || resolvedSession.accessToken;
        }
      }
    } catch {
      // Graceful fallback when NextAuth is uninitialized or in headless worker
    }
  }

  userId = userId || "default-user";

  c.set("userId", userId);
  c.set("accessToken", accessToken);
  c.set("session", session);

  await next();
};
