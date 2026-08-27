import { VaultStats } from "@/components/vault-uploader";

// Production Cloud: Always use relative origin or production domain
const CLOUD_API_URL = "";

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
