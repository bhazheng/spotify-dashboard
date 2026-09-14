import { handlers } from "@/auth";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

function normalizeRequest(req: Request): NextRequest {
  const url = new URL(req.url);
  if (url.hostname === "localhost") {
    url.hostname = "127.0.0.1";
  }
  const headers = new Headers(req.headers);
  const host = headers.get("host");
  if (host && host.includes("localhost")) {
    headers.set("host", host.replace("localhost", "127.0.0.1"));
  }
  const fHost = headers.get("x-forwarded-host");
  if (fHost && fHost.includes("localhost")) {
    headers.set("x-forwarded-host", fHost.replace("localhost", "127.0.0.1"));
  }

  const isMutation = req.method !== "GET" && req.method !== "HEAD";
  return new NextRequest(url.toString(), {
    method: req.method,
    headers,
    ...(isMutation && req.body ? { body: req.body, duplex: "half" as const } : {}),
  });
}

async function normalizeResponse(res: Response): Promise<Response> {
  const headers = new Headers(res.headers);

  // 1. Rewrite Location redirect header if pointing to localhost
  const location = headers.get("Location");
  if (location && (location.includes("localhost:3000") || location.includes("localhost%3A3000"))) {
    headers.set(
      "Location",
      location
        .replace(/localhost:3000/g, "127.0.0.1:3000")
        .replace(/localhost%3A3000/g, "127.0.0.1%3A3000")
    );
  }

  // 2. Rewrite JSON body (such as { url: "https://accounts.spotify.com/authorize?..." })
  const contentType = headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const rawText = await res.text();
    const replacedText = rawText
      .replace(/localhost:3000/g, "127.0.0.1:3000")
      .replace(/localhost%3A3000/g, "127.0.0.1%3A3000");
    return new Response(replacedText, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export async function GET(req: Request) {
  const res = await handlers.GET(normalizeRequest(req));
  return normalizeResponse(res);
}

export async function POST(req: Request) {
  const res = await handlers.POST(normalizeRequest(req));
  return normalizeResponse(res);
}
