import { NextResponse } from "next/server";
import { VaultService } from "@/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const isCloudHealthy = await VaultService.checkCloudHealth();
  return NextResponse.json({
    status: "ok",
    cloudAvailable: isCloudHealthy,
    timestamp: new Date().toISOString(),
  });
}
