import { NextRequest, NextResponse } from "next/server";
import { VaultService } from "@/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const backupRes = await VaultService.backupZipToR2(file);

    return NextResponse.json({
      success: backupRes.success,
      key: backupRes.key,
      sizeBytes: file.size,
      storage: "local-cloudflare-r2",
    });
  } catch (error) {
    console.error("[POST /api/vault/backup] Error:", error);
    return NextResponse.json({ error: "Failed to backup zip to local R2" }, { status: 500 });
  }
}
