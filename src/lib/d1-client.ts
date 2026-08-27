/**
 * D1-Secret-REST Client (https://github.com/Brayden/d1-secret-rest)
 * 
 * Exclusively communicates with Cloudflare D1 via the Brayden/d1-secret-rest HTTP REST protocol
 * using `/query` and `/rest/:table` endpoints authenticated with `X-Secret-Key` / `Authorization: Bearer`.
 */

const D1_WORKER_URL =
  process.env.NEXT_PUBLIC_WORKER_URL ||
  process.env.NEXT_PUBLIC_CLOUD_API_URL ||
  "https://spotify-dashboard.bhazheng.workers.dev";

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

export class D1Client {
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
   * Execute a single parameterized SQL query against Cloudflare D1 via /query REST API
   */
  static async query<T = any>(sql: string, params: any[] = []): Promise<D1QueryResult<T>> {
    const res = await fetch(`${D1_WORKER_URL}/query`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({
        query: sql,
        params,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `D1 REST query failed with HTTP status ${res.status}`);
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
  }

  /**
   * Execute batch SQL statements in a single atomic transaction against Cloudflare D1 via /query REST API
   */
  static async batch<T = any>(
    queries: Array<{ sql: string; params?: any[] }>
  ): Promise<D1QueryResult<T>[]> {
    const res = await fetch(`${D1_WORKER_URL}/query`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({
        batch: queries.map((q) => ({ query: q.sql, params: q.params || [] })),
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `D1 REST batch failed with HTTP status ${res.status}`);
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
  }

  /**
   * Fluent CRUD operations directly querying Cloudflare D1 via /rest/:table REST API
   */
  static table<T = any>(tableName: "artists" | "albums" | "tracks" | "plays" | string) {
    return {
      /**
       * GET /rest/:table (List & Filter)
       */
      async list(options?: {
        limit?: number;
        offset?: number;
        sort_by?: string;
        order?: "asc" | "desc" | "ASC" | "DESC";
        [key: string]: any;
      }): Promise<T[]> {
        const url = new URL(`${D1_WORKER_URL}/rest/${tableName}`);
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
          throw new Error(err.error || `Failed to fetch /rest/${tableName}`);
        }

        const data = await res.json();
        return (data.results || data) as T[];
      },

      /**
       * GET /rest/:table/:id (Point lookup)
       */
      async get(id: string | number): Promise<T | null> {
        const res = await fetch(`${D1_WORKER_URL}/rest/${tableName}/${encodeURIComponent(String(id))}`, {
          headers: D1Client.getHeaders(),
        });

        if (res.status === 404) return null;
        if (!res.ok) return null;

        const data = await res.json();
        return (data.results?.[0] || data) as T;
      },

      /**
       * POST /rest/:table (Create record)
       */
      async create(data: Partial<T>): Promise<{ message: string; data: T }> {
        const res = await fetch(`${D1_WORKER_URL}/rest/${tableName}`, {
          method: "POST",
          headers: D1Client.getHeaders(),
          body: JSON.stringify(data),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to create record in /rest/${tableName}`);
        }

        return res.json();
      },

      /**
       * PATCH /rest/:table/:id (Update record)
       */
      async update(id: string | number, data: Partial<T>): Promise<{ message: string; data: T }> {
        const res = await fetch(`${D1_WORKER_URL}/rest/${tableName}/${encodeURIComponent(String(id))}`, {
          method: "PATCH",
          headers: D1Client.getHeaders(),
          body: JSON.stringify(data),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to update record in /rest/${tableName}/${id}`);
        }

        return res.json();
      },

      /**
       * DELETE /rest/:table/:id (Delete record)
       */
      async delete(id: string | number): Promise<{ message: string }> {
        const res = await fetch(`${D1_WORKER_URL}/rest/${tableName}/${encodeURIComponent(String(id))}`, {
          method: "DELETE",
          headers: D1Client.getHeaders(),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to delete record in /rest/${tableName}/${id}`);
        }

        return res.json();
      },
    };
  }
}
