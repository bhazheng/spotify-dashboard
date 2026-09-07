import { Hono } from "hono";
import { HonoEnv } from "../types";
import { secretAuth } from "../middleware/auth";

export const queryRouter = new Hono<HonoEnv>();

const handleQuery = async (c: any) => {
  const body = (await c.req.json().catch(() => ({}))) as any;
  const queryText = body.sql || body.query;

  // Single query execution
  if (queryText) {
    const params = Array.isArray(body.params) ? body.params : [];
    const stmt = c.env.DB.prepare(queryText).bind(...params);
    const result = await stmt.all();
    return c.json(result);
  }

  // Batch queries execution
  if (Array.isArray(body.batch)) {
    const CHUNK = 400; // Calibrated to 80% Cloudflare limit (~64KB per batch)
    const allResults: any[] = [];

    for (let i = 0; i < body.batch.length; i += CHUNK) {
      const chunk = body.batch.slice(i, i + CHUNK);
      const statements = chunk.map((item: any) => {
        const params = Array.isArray(item.params) ? item.params : [];
        return c.env.DB.prepare(item.sql || item.query).bind(...params);
      });
      const subResults = await c.env.DB.batch(statements);
      allResults.push(...subResults);
    }

    return c.json({ success: true, result: allResults });
  }

  return c.json(
    { error: "Invalid payload. Provide 'query'/'sql' + 'params', or 'batch' array." },
    400
  );
};

queryRouter.post("/query", secretAuth, handleQuery);
queryRouter.post("/api/query", secretAuth, handleQuery);
queryRouter.post("/api/d1/query", secretAuth, handleQuery);
