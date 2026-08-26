import { VaultStats } from "@/components/vault-uploader";

// Production fallback: Worker URL from environment variable or local development fallback
const CLOUD_API_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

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
  try {
    const res = await fetch(`${CLOUD_API_URL}/api/health`, {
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
 * Fetch Aggregated Vault Stats directly from Cloudflare D1 SQL.
 */
export async function getCloudVaultStats(
  startTimestamp: number = 0,
  endTimestamp: number = Date.now(),
  sortBy: "plays" | "ms" = "ms"
): Promise<CloudStatsResponse> {
  const url = `${CLOUD_API_URL}/api/vault/stats?start=${startTimestamp}&end=${endTimestamp}&sortBy=${sortBy}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch stats from Cloudflare D1: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Fetch Artist deep dive details from Cloudflare D1.
 */
export async function getCloudArtistDeepDive(artistName: string): Promise<CloudArtistDetailResponse> {
  const url = `${CLOUD_API_URL}/api/vault/artist/${encodeURIComponent(artistName)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch artist details from Cloudflare D1: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Backup master raw ZIP archive to Cloudflare R2 bucket.
 */
export async function backupZipToCloudR2(fileBlob: Blob | ArrayBuffer): Promise<{ success: boolean; key: string }> {
  const url = `${CLOUD_API_URL}/api/vault/backup-zip`;
  const res = await fetch(url, {
    method: "POST",
    body: fileBlob,
    headers: {
      "Content-Type": "application/zip",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to backup ZIP to Cloudflare R2: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Ingest a batch of streaming history records into Cloudflare D1 database in safe chunks of 60.
 */
export async function batchIngestToCloudD1(records: any[]): Promise<{ success: boolean; processed: number }> {
  const url = `${CLOUD_API_URL}/api/vault/batch-ingest`;
  const CHUNK_SIZE = 60;
  let totalProcessed = 0;

  for (let i = 0; i < records.length; i += CHUNK_SIZE) {
    const chunk = records.slice(i, i + CHUNK_SIZE);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chunk),
      });
      if (res.ok) {
        totalProcessed += chunk.length;
      }
    } catch {
      // Non-blocking catch to ensure local IndexedDB ingestion completes without interruption
    }
  }

  return { success: true, processed: totalProcessed };
}

export async function saveModelToCloudR2(modelBlob: Blob | ArrayBuffer, modelName: string): Promise<{ success: boolean; key: string }> {
  const url = `${CLOUD_API_URL}/api/vault/model/${encodeURIComponent(modelName)}`;
  const res = await fetch(url, {
    method: "POST",
    body: modelBlob,
    headers: {
      "Content-Type": "application/octet-stream",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to save model to Cloudflare R2: ${res.statusText}`);
  }
  return res.json();
}

export function getModelUrlFromCloudR2(modelName: string): string {
  return `${CLOUD_API_URL}/api/vault/model/${encodeURIComponent(modelName)}`;
}
