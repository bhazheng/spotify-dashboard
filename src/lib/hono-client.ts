import { hc } from "hono/client";
import type { AppType } from "@/server/hono/app";

/**
 * Pre-calculate client type for optimal TypeScript performance
 * as recommended in Hono official documentation (hono.dev/docs/guides/rpc)
 */
export type HonoApiClient = ReturnType<typeof hc<AppType>>;

export function createHonoClient(baseUrl?: string): HonoApiClient {
  const url =
    baseUrl ||
    (typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:3000");

  return hc<AppType>(url);
}

export const honoClient = createHonoClient();
