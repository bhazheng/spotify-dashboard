import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Id, X-Secret-Key, X-D1-Secret",
};

export async function OPTIONS() {
  return new NextResponse(null, { headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    let db: any = null;
    try {
      const { env } = await getCloudflareContext({ async: true });
      if (env && (env as any).DB) {
        db = (env as any).DB;
      }
    } catch {
      const localEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
      if (localEnv && typeof localEnv.prepare === "function") db = localEnv;
    }

    const body = (await req.json()) as any;

    // If native Cloudflare D1 binding is present
    if (db && typeof db.prepare === "function") {
      const queryText = body.sql || body.query;

      // 1. Single query execution
      if (queryText) {
        const params = Array.isArray(body.params) ? body.params : [];
        const stmt = db.prepare(queryText).bind(...params);
        const result = await stmt.all();
        return NextResponse.json(result, { headers: CORS_HEADERS });
      }

      // 2. Batch queries execution
      if (Array.isArray(body.batch)) {
        const CHUNK = 400; // Calibrated to 80% Cloudflare limit (~64KB per batch)
        const allResults: any[] = [];

        for (let i = 0; i < body.batch.length; i += CHUNK) {
          const chunk = body.batch.slice(i, i + CHUNK);
          const statements = chunk.map((item: any) => {
            const params = Array.isArray(item.params) ? item.params : [];
            return db.prepare(item.sql || item.query).bind(...params);
          });

          if (typeof db.batch === "function") {
            const chunkResults = await db.batch(statements);
            allResults.push(...chunkResults);
          } else {
            for (const stmt of statements) {
              const res = await stmt.all();
              allResults.push(res);
            }
          }
        }

        return NextResponse.json(allResults, { headers: CORS_HEADERS });
      }

      return NextResponse.json({ error: "No query or batch provided" }, { status: 400, headers: CORS_HEADERS });
    }

    // Fallback for local development when standalone worker is running
    const workerUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";
    const res = await fetch(`${workerUrl}/query`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(req.headers.get("Authorization") && { Authorization: req.headers.get("Authorization")! }),
        ...(req.headers.get("X-Secret-Key") && { "X-Secret-Key": req.headers.get("X-Secret-Key")! }),
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
  } catch (error: any) {
    console.error("[POST /api/query] Error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500, headers: CORS_HEADERS });
  }
}
