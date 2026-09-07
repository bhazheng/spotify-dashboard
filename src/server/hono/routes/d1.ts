import { Hono } from "hono";
import { HonoEnv } from "../types";
import { secretAuth } from "../middleware/auth";
import { D1Client } from "@/lib/d1-client";
import {
  handleRestGet,
  handleRestPost,
  handleRestUpdate,
  handleRestDelete,
} from "@/lib/rest-d1";

export const d1Router = new Hono<HonoEnv>();

// Helper to resolve D1 Database instance (native binding from c.env.DB or local emulator fallback)
async function getDb(c: any): Promise<any> {
  if (c.env?.DB && typeof c.env.DB.prepare === "function") {
    return c.env.DB;
  }
  return D1Client.getNativeDbInstance();
}

// Unified Query Handler for Hono (/api/query, /api/d1/query, /query)
const handleQuery = async (c: any) => {
  try {
    const body = (await c.req.json().catch(() => ({}))) as any;
    const queryText = body.sql || body.query;
    const db = await getDb(c);

    // 1. Single SQL query execution
    if (queryText) {
      const params = Array.isArray(body.params) ? body.params : [];
      if (db && typeof db.prepare === "function") {
        const stmt = db.prepare(queryText).bind(...params);
        const result = await stmt.all();
        return c.json(result);
      }
      const res = await D1Client.query(queryText, params);
      return c.json(res);
    }

    // 2. Batched SQL queries execution (chunked to 400 statements for Cloudflare limits)
    if (Array.isArray(body.batch)) {
      const CHUNK = 400;
      const allResults: any[] = [];

      if (db && typeof db.batch === "function") {
        for (let i = 0; i < body.batch.length; i += CHUNK) {
          const chunk = body.batch.slice(i, i + CHUNK);
          const statements = chunk.map((item: any) => {
            const params = Array.isArray(item.params) ? item.params : [];
            return db.prepare(item.sql || item.query).bind(...params);
          });
          const subResults = await db.batch(statements);
          allResults.push(...subResults);
        }
        return c.json({ success: true, result: allResults });
      }

      // Fallback via D1Client batching
      for (let i = 0; i < body.batch.length; i += CHUNK) {
        const chunk = body.batch.slice(i, i + CHUNK);
        const subResults = await D1Client.batch(chunk);
        allResults.push(...subResults);
      }

      return c.json({ success: true, result: allResults });
    }

    return c.json(
      { error: "Invalid payload. Provide 'query'/'sql' + 'params', or 'batch' array." },
      400
    );
  } catch (err: any) {
    return c.json({ error: err.message || "Query failed" }, 500);
  }
};

d1Router.post("/api/query", secretAuth, handleQuery);
d1Router.post("/api/d1/query", secretAuth, handleQuery);
d1Router.post("/query", secretAuth, handleQuery);

// Dynamic REST table endpoints
d1Router.use("/api/rest/*", secretAuth);
d1Router.use("/rest/*", secretAuth);

const handleRest = (isApiPrefix = false) => {
  const path = isApiPrefix ? "/api/rest/:table/:id?" : "/rest/:table/:id?";

  d1Router.get(path, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    const url = new URL(c.req.url);
    const db = await getDb(c);
    const res = await handleRestGet(db, url, table, id ? decodeURIComponent(id) : undefined);
    const data = await res.json();
    return c.json(data, res.status as any);
  });

  d1Router.post(isApiPrefix ? "/api/rest/:table" : "/rest/:table", async (c) => {
    const table = c.req.param("table");
    const data = await c.req.json().catch(() => null);
    const db = await getDb(c);
    const res = await handleRestPost(db, table, data);
    const json = await res.json();
    return c.json(json, res.status as any);
  });

  d1Router.put(path, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!id) return c.json({ error: "Record ID required" }, 400);
    const data = await c.req.json().catch(() => null);
    const db = await getDb(c);
    const res = await handleRestUpdate(db, table, decodeURIComponent(id), data);
    const json = await res.json();
    return c.json(json, res.status as any);
  });

  d1Router.patch(path, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!id) return c.json({ error: "Record ID required" }, 400);
    const data = await c.req.json().catch(() => null);
    const db = await getDb(c);
    const res = await handleRestUpdate(db, table, decodeURIComponent(id), data);
    const json = await res.json();
    return c.json(json, res.status as any);
  });

  d1Router.delete(path, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!id) return c.json({ error: "Record ID required" }, 400);
    const db = await getDb(c);
    const res = await handleRestDelete(db, table, decodeURIComponent(id));
    const json = await res.json();
    return c.json(json, res.status as any);
  });
};

handleRest(true);
handleRest(false);
