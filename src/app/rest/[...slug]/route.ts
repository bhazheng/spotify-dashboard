import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  handleRestGet,
  handleRestPost,
  handleRestUpdate,
  handleRestDelete,
} from "@/lib/rest-d1";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Id, X-Secret-Key, X-D1-Secret",
};

export async function OPTIONS() {
  return new NextResponse(null, { headers: CORS_HEADERS });
}

async function getDatabase(): Promise<any> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    if (env && (env as any).DB) {
      return (env as any).DB;
    }
  } catch {}
  const localEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
  if (localEnv && typeof localEnv.prepare === "function") return localEnv;
  return null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const tableName = slug[0];
  const id = slug[1];

  const db = await getDatabase();
  if (db) {
    const url = new URL(req.url);
    const res = await handleRestGet(db, url, tableName, id);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
  }

  // Fallback to local worker
  const workerUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";
  const targetUrl = new URL(`${workerUrl}/rest/${slug.join("/")}`);
  new URL(req.url).searchParams.forEach((v, k) => targetUrl.searchParams.set(k, v));

  const res = await fetch(targetUrl.toString(), {
    headers: {
      ...(req.headers.get("Authorization") && { Authorization: req.headers.get("Authorization")! }),
      ...(req.headers.get("X-Secret-Key") && { "X-Secret-Key": req.headers.get("X-Secret-Key")! }),
    },
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const tableName = slug[0];

  const db = await getDatabase();
  const body = await req.json().catch(() => ({}));

  if (db) {
    const res = await handleRestPost(db, tableName, body);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
  }

  const workerUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";
  const res = await fetch(`${workerUrl}/rest/${tableName}`, {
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
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const tableName = slug[0];
  const id = slug[1];

  const db = await getDatabase();
  const body = await req.json().catch(() => ({}));

  if (db) {
    const res = await handleRestUpdate(db, tableName, id, body);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
  }

  const workerUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";
  const res = await fetch(`${workerUrl}/rest/${tableName}/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(req.headers.get("Authorization") && { Authorization: req.headers.get("Authorization")! }),
      ...(req.headers.get("X-Secret-Key") && { "X-Secret-Key": req.headers.get("X-Secret-Key")! }),
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const tableName = slug[0];
  const id = slug[1];

  const db = await getDatabase();
  if (db) {
    const res = await handleRestDelete(db, tableName, id);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
  }

  const workerUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";
  const res = await fetch(`${workerUrl}/rest/${tableName}/${id}`, {
    method: "DELETE",
    headers: {
      ...(req.headers.get("Authorization") && { Authorization: req.headers.get("Authorization")! }),
      ...(req.headers.get("X-Secret-Key") && { "X-Secret-Key": req.headers.get("X-Secret-Key")! }),
    },
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status, headers: CORS_HEADERS });
}
