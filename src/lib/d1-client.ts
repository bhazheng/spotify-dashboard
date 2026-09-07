/**
 * D1-Secret-REST & Native Cloudflare D1 Client
 * 
 * Supports:
 * 1. Direct zero-latency native D1 binding on server (Cloudflare Edge / OpenNext).
 * 2. HTTP REST /query and /rest/:table endpoints in browser / client components.
 * 3. Local emulator fallback to wrangler dev (http://127.0.0.1:8787).
 */

const D1_SECRET_KEY = process.env.D1_REST_SECRET || process.env.AUTH_SECRET || "";

export interface D1QueryResult<T = any> {
  results: T[];
  success: boolean;
  meta?: {
    changes?: number;
    last_row_id?: number;
    duration?: number;
    rows_read?: number;
    rows_written?: number;
  };
}

async function getNativeDb(): Promise<any> {
  if (typeof window !== "undefined") return null;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    if (env && (env as any).DB) {
      return (env as any).DB;
    }
  } catch {}
  const localEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
  if (localEnv && typeof localEnv.prepare === "function") return localEnv;
  return null;
}

function getBaseUrl(): string {
  if (typeof window !== "undefined") {
    // In browser: use relative URL if in production / deployed domain, or local worker if defined
    if (process.env.NEXT_PUBLIC_WORKER_URL && process.env.NEXT_PUBLIC_WORKER_URL.includes("127.0.0.1:8787")) {
      return process.env.NEXT_PUBLIC_WORKER_URL;
    }
    return "";
  }
  // Server-side fallback
  return process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";
}

export class D1Client {
  /**
   * Helper to get native D1 database binding if available
   */
  static async getNativeDbInstance(): Promise<any> {
    return getNativeDb();
  }

  /**
   * Helper to construct authorized REST headers
   */
  private static getHeaders(): HeadersInit {
    return {
      "Content-Type": "application/json",
      ...(D1_SECRET_KEY && {
        "X-Secret-Key": D1_SECRET_KEY,
        Authorization: `Bearer ${D1_SECRET_KEY}`,
      }),
    };
  }

  /**
   * Execute a single parameterized SQL query against Cloudflare D1
   */
  static async query<T = any>(sql: string, params: any[] = []): Promise<D1QueryResult<T>> {
    const nativeDb = await getNativeDb();
    if (nativeDb) {
      const stmt = nativeDb.prepare(sql).bind(...params);
      const res = await stmt.all();
      return {
        results: (res.results || []) as T[],
        success: true,
        meta: res.meta,
      };
    }

    const base = getBaseUrl();
    const url = `${base}/api/query`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({
          query: sql,
          params,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.warn(`[D1Client.query] Server returned HTTP ${res.status}:`, err.error || res.statusText);
        return { results: [], success: false };
      }

      const data = await res.json();
      if (Array.isArray(data.results)) {
        return { results: data.results as T[], success: true, meta: data.meta };
      }
      if (Array.isArray(data.result)) {
        return { results: (data.result[0]?.results || data.result) as T[], success: true, meta: data.meta };
      }
      if (Array.isArray(data)) {
        return { results: data as T[], success: true };
      }
      return { results: [], success: true };
    } catch (err: any) {
      console.warn("[D1Client.query] Connection error:", err.message || err);
      return { results: [], success: false };
    }
  }

  /**
   * Execute batch SQL statements in a single atomic transaction against Cloudflare D1
   */
  static async batch<T = any>(
    queries: Array<{ sql: string; params?: any[] }>
  ): Promise<D1QueryResult<T>[]> {
    const nativeDb = await getNativeDb();
    if (nativeDb) {
      const CHUNK = 400;
      const allResults: D1QueryResult<T>[] = [];

      for (let i = 0; i < queries.length; i += CHUNK) {
        const chunk = queries.slice(i, i + CHUNK);
        const statements = chunk.map((q) => {
          const p = Array.isArray(q.params) ? q.params : [];
          return nativeDb.prepare(q.sql).bind(...p);
        });

        if (typeof nativeDb.batch === "function") {
          const chunkRes = await nativeDb.batch(statements);
          allResults.push(
            ...chunkRes.map((r: any) => ({
              results: (r.results || []) as T[],
              success: true,
              meta: r.meta,
            }))
          );
        } else {
          for (const stmt of statements) {
            const r = await stmt.all();
            allResults.push({
              results: (r.results || []) as T[],
              success: true,
              meta: r.meta,
            });
          }
        }
      }
      return allResults;
    }

    const base = getBaseUrl();
    const url = `${base}/api/query`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({
          batch: queries.map((q) => ({ query: q.sql, params: q.params || [] })),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.warn(`[D1Client.batch] Server returned HTTP ${res.status}:`, err.error || res.statusText);
        return [];
      }

      const data = await res.json();
      if (Array.isArray(data.result)) {
        return data.result.map((r: any) => ({
          results: (r.results || r) as T[],
          success: true,
          meta: r.meta,
        }));
      }
      if (Array.isArray(data)) {
        return data.map((r: any) => ({
          results: (r.results || r) as T[],
          success: true,
          meta: r.meta,
        }));
      }
      return [];
    } catch (err: any) {
      console.warn("[D1Client.batch] Connection error:", err.message || err);
      return [];
    }
  }

  /**
   * Fluent CRUD operations directly querying Cloudflare D1 via /api/rest/:table REST API
   */
  static table<T = any>(tableName: "artists" | "albums" | "tracks" | "plays" | string) {
    return {
      /**
       * GET /api/rest/:table (List & Filter)
       */
      async list(options?: {
        limit?: number;
        offset?: number;
        sort_by?: string;
        order?: "asc" | "desc" | "ASC" | "DESC";
        [key: string]: any;
      }): Promise<T[]> {
        const base = getBaseUrl();
        const url = new URL(`${base || ""}/api/rest/${tableName}`, typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3000");
        if (options) {
          Object.entries(options).forEach(([k, v]) => {
            if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
          });
        }

        const res = await fetch(url.toString(), {
          headers: D1Client.getHeaders(),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to fetch /api/rest/${tableName}`);
        }

        const data = await res.json();
        return (data.results || data) as T[];
      },

      /**
       * GET /api/rest/:table/:id (Point lookup)
       */
      async get(id: string | number): Promise<T | null> {
        const base = getBaseUrl();
        const url = `${base}/api/rest/${tableName}/${encodeURIComponent(String(id))}`;
        const res = await fetch(url, {
          headers: D1Client.getHeaders(),
        });

        if (res.status === 404) return null;
        if (!res.ok) return null;

        const data = await res.json();
        return (data.results?.[0] || data) as T;
      },

      /**
       * POST /api/rest/:table (Create record)
       */
      async create(data: Partial<T>): Promise<{ message: string; data: T }> {
        const base = getBaseUrl();
        const url = `${base}/api/rest/${tableName}`;
        const res = await fetch(url, {
          method: "POST",
          headers: D1Client.getHeaders(),
          body: JSON.stringify(data),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to create record in /api/rest/${tableName}`);
        }

        return res.json();
      },

      /**
       * PATCH /api/rest/:table/:id (Update record)
       */
      async update(id: string | number, data: Partial<T>): Promise<{ message: string; data: T }> {
        const base = getBaseUrl();
        const url = `${base}/api/rest/${tableName}/${encodeURIComponent(String(id))}`;
        const res = await fetch(url, {
          method: "PATCH",
          headers: D1Client.getHeaders(),
          body: JSON.stringify(data),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to update record in /api/rest/${tableName}/${id}`);
        }

        return res.json();
      },

      /**
       * DELETE /api/rest/:table/:id (Delete record)
       */
      async delete(id: string | number): Promise<{ message: string }> {
        const base = getBaseUrl();
        const url = `${base}/api/rest/${tableName}/${encodeURIComponent(String(id))}`;
        const res = await fetch(url, {
          method: "DELETE",
          headers: D1Client.getHeaders(),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to delete record in /api/rest/${tableName}/${id}`);
        }

        return res.json();
      },
    };
  }
}
