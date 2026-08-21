import { handlers } from "@/auth";
import { NextRequest } from "next/server";
export const dynamic = 'force-dynamic';

async function fixResponse(res: Response): Promise<Response> {
  const location = res.headers.get("location");
  let newLocation: string | null = null;

  if (location && (location.includes("localhost") || location.includes("localhost%3A3000"))) {
    newLocation = location
      .replace(/localhost%3A3000/g, "127.0.0.1%3A3000")
      .replace(/localhost:3000/g, "127.0.0.1:3000");
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json") || contentType.includes("text/")) {
    const text = await res.text();
    let bodyText = text;
    if (text.includes("localhost%3A3000") || text.includes("localhost:3000")) {
      bodyText = text
        .replace(/localhost%3A3000/g, "127.0.0.1%3A3000")
        .replace(/http:\/\/localhost:3000/g, "http://127.0.0.1:3000");
    }

    const headers = new Headers(res.headers);
    if (newLocation) {
      headers.set("location", newLocation);
    }
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (setCookies.length > 0) {
      headers.delete("set-cookie");
      for (const cookie of setCookies) {
        headers.append("set-cookie", cookie);
      }
    }
    return new Response(bodyText, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  if (newLocation) {
    const headers = new Headers(res.headers);
    headers.set("location", newLocation);
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (setCookies.length > 0) {
      headers.delete("set-cookie");
      for (const cookie of setCookies) {
        headers.append("set-cookie", cookie);
      }
    }
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  return res;
}

export async function GET(req: NextRequest) {
  const res = await handlers.GET(req);
  return fixResponse(res);
}

export async function POST(req: NextRequest) {
  const res = await handlers.POST(req);
  return fixResponse(res);
}








