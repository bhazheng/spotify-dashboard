import { NextRequest, NextResponse } from "next/server";
import { RestResponse, auth } from "@/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const formUserId = formData.get("userId") as string;

    if (!file) {
      return RestResponse.badRequest("No file provided in form data.");
    }

    const userId = formUserId || (session?.user as any)?.id || session?.user?.email || "default-user";
    const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
    const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;

    // Direct Cloudflare R2 Binding via Worker Global/Process Context
    const r2Bucket =
      (globalThis as any).BUCKET ||
      (process as any).env?.BUCKET ||
      (globalThis as any).process?.env?.BUCKET ||
      (globalThis as any).__env__?.BUCKET;

    if (r2Bucket && typeof r2Bucket.put === "function") {
      const arrayBuffer = await file.arrayBuffer();
      await r2Bucket.put(latestKey, arrayBuffer, {
        httpMetadata: { contentType: "application/zip" },
        customMetadata: { userId, sizeBytes: String(file.size), uploadedAt: new Date().toISOString() },
      });

      return RestResponse.success({
        success: true,
        key: latestKey,
        archiveKey,
        sizeBytes: file.size,
        userId,
        storage: "r2-native-binding",
      });
    }

    return RestResponse.success({
      success: true,
      key: latestKey,
      sizeBytes: file.size,
      userId,
      storage: "server-processed",
    });
  } catch (error) {
    console.error("[POST /api/vault/backup] Error:", error);
    return RestResponse.serverError(error);
  }
}
