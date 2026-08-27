import { NextResponse } from "next/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

export async function GET() {
  let isD1Healthy = false;
  try {
    const res = await D1Client.query("SELECT 1 as alive;");
    isD1Healthy = res.success;
  } catch {
    isD1Healthy = false;
  }

  return NextResponse.json({
    status: "ok",
    cloudAvailable: isD1Healthy,
    d1Database: isD1Healthy ? "connected" : "offline",
    standard: "brayden/d1-secret-rest",
    timestamp: new Date().toISOString(),
  });
}
