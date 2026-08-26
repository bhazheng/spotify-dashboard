import { NextRequest, NextResponse } from "next/server";
import { VaultService, auth } from "@/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const formUserId = formData.get("userId") as string;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const userId = formUserId || (session?.user as any)?.id || session?.user?.email || "default-user";
    const backupRes = await VaultService.backupZipToR2(file, userId);

    return NextResponse.json({
      success: backupRes.success,
      key: backupRes.key,
      sizeBytes: file.size,
      userId,
      storage: "cloudflare-r2",
    });
  } catch (error) {
    console.error("[POST /api/vault/backup] Error:", error);
    return NextResponse.json({ error: "Failed to backup zip to Cloudflare R2" }, { status: 500 });
  }
}
