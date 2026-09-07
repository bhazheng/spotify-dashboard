import { app } from "@/server/hono/app";

export const dynamic = "force-dynamic";

const handler = async (req: Request, context: any) => {
  let env: any = undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const cf = await getCloudflareContext({ async: true });
    if (cf?.env) env = cf.env;
  } catch {}

  if (!env) {
    env = (process as any).env || (globalThis as any).env;
  }

  return app.fetch(req, env, context);
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
