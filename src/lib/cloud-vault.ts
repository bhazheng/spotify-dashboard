import { VaultStats } from "@/components/vault-uploader";

// Production: Use relative origin (/api/vault/...) so all requests route through the Next.js Cloudflare server with full bindings
const CLOUD_API_URL = typeof window !== "undefined" && window.location.hostname === "localhost" ? "http://127.0.0.1:8787" : "";

export interface CloudStatsResponse extends Omit<VaultStats, "storageTarget"> {
  storageTarget: "indexeddb" | "cloudflare-d1-r2" | "hybrid";
}

export interface CloudArtistDetailResponse {
  topTracks: Array<{ id: string; name: string; plays: number; ms: number }>;
  timeline: Array<{ ym: string; plays: number; ms: number }>;
}

/**
 * Check if the Cloudflare Edge Worker API is alive and reachable.
 */
export async function checkCloudHealth(): Promise<boolean> {
  const url = CLOUD_API_URL ? `${CLOUD_API_URL}/api/health` : "/api/vault/health";
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const isCloudVaultAvailable = checkCloudHealth;

/**
 * Fetch Aggregated Vault Stats directly from Cloudflare D1 SQL scoped to current user.
 */
export async function getCloudVaultStats(
  startTimestamp: number = 0,
  endTimestamp: number = Date.now(),
  sortBy: "plays" | "ms" = "ms",
  userId: string = "default-user"
): Promise<CloudStatsResponse> {
  const base = CLOUD_API_URL || "";
  const url = `${base}/api/vault/stats?start=${startTimestamp}&end=${endTimestamp}&sortBy=${sortBy}&userId=${encodeURIComponent(userId)}`;
  const res = await fetch(url, {
    headers: { "X-User-Id": userId },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch stats from Cloudflare D1: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Fetch Artist deep dive details from Cloudflare D1 scoped to user.
 */
export async function getCloudArtistDeepDive(
  artistName: string,
  userId: string = "default-user"
): Promise<CloudArtistDetailResponse> {
  const base = CLOUD_API_URL || "";
  const url = `${base}/api/vault/artist/${encodeURIComponent(artistName)}`;
  const res = await fetch(url, {
    headers: { "X-User-Id": userId },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch artist details from Cloudflare D1: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Backup master raw ZIP archive to Cloudflare R2 bucket scoped to user folder.
 */
export async function backupZipToCloudR2(
  fileBlob: Blob | ArrayBuffer,
  userId: string = "default-user"
): Promise<{ success: boolean; key: string }> {
  // 1. Try internal Next.js REST route
  try {
    const formData = new FormData();
    formData.append("file", fileBlob instanceof Blob ? fileBlob : new Blob([fileBlob]));
    formData.append("userId", userId);

    const res = await fetch("/api/vault/backup", {
      method: "POST",
      body: formData,
    });
    if (res.ok) return res.json();
  } catch {
    // ignore
  }

  // 2. Direct Worker endpoint
  const base = CLOUD_API_URL || "";
  const url = `${base}/api/vault/backup-zip?userId=${encodeURIComponent(userId)}`;
  const res = await fetch(url, {
    method: "POST",
    body: fileBlob,
    headers: {
      "Content-Type": "application/zip",
      "X-User-Id": userId,
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to backup ZIP to Cloudflare R2: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Ingest a batch of streaming history records into Cloudflare D1 database in safe chunks of 50.
 * Automatically tries internal server route `/api/vault/ingest` first before direct worker fetch.
 */
export async function batchIngestToCloudD1(
  records: any[],
  userId: string = "default-user"
): Promise<{ success: boolean; processed: number }> {
  const CHUNK_SIZE = 50;
  let totalProcessed = 0;

  for (let i = 0; i < records.length; i += CHUNK_SIZE) {
    const chunk = records.slice(i, i + CHUNK_SIZE);
    let success = false;

    // 1. Try Next.js server-side route
    try {
      const res = await fetch("/api/vault/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          records: chunk,
        }),
      });
      if (res.ok) {
        totalProcessed += chunk.length;
        success = true;
      }
    } catch {
      // ignore
    }

    // 2. Fallback to direct Worker endpoint if Next.js route wasn't reached
    if (!success && CLOUD_API_URL) {
      try {
        const res = await fetch(`${CLOUD_API_URL}/api/vault/batch-ingest`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-User-Id": userId,
          },
          body: JSON.stringify({
            userId,
            records: chunk,
          }),
        });
        if (res.ok) {
          totalProcessed += chunk.length;
        }
      } catch {
        // non-blocking
      }
    }
  }

  return { success: true, processed: totalProcessed };
}

export async function saveModelToCloudR2(
  modelBlob: Blob | ArrayBuffer,
  modelName: string,
  userId: string = "default-user"
): Promise<{ success: boolean; key: string }> {
  const base = CLOUD_API_URL || "";
  const url = `${base}/api/vault/model/${encodeURIComponent(modelName)}`;
  const res = await fetch(url, {
    method: "POST",
    body: modelBlob,
    headers: {
      "Content-Type": "application/octet-stream",
      "X-User-Id": userId,
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to save model to Cloudflare R2: ${res.statusText}`);
  }
  return res.json();
}

export function getModelUrlFromCloudR2(modelName: string, userId: string = "default-user"): string {
  const base = CLOUD_API_URL || "";
  return `${base}/api/vault/model/${encodeURIComponent(modelName)}?userId=${encodeURIComponent(userId)}`;
}
