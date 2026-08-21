/**
 * Client adapter for Cloudflare D1 (SQL) and R2 (Blob Storage)
 * Supports falling back gracefully to local IndexedDB when offline.
 */

const CLOUD_API_URL = process.env.NEXT_PUBLIC_CLOUDFLARE_WORKER_URL || "http://127.0.0.1:8787";

export interface CloudStatsResponse {
  totalPlays: number;
  totalMsPlayed: number;
  firstPlayDate: string;
  lastPlayDate: string;
  topArtists: { name: string; plays: number; ms: number }[];
  topTracks: { name: string; artist: string; plays: number; ms: number }[];
}

export interface CloudArtistDetailResponse {
  topTracks: { name: string; uri: string; plays: number; ms: number }[];
  timeline: { ym: string; plays: number }[];
}

/**
 * Check if the Cloudflare Worker local or remote instance is reachable.
 */
export async function checkCloudHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${CLOUD_API_URL}/api/health`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Fetch aggregated statistics from Cloudflare D1.
 */
export async function getCloudStatsByDateRange(
  startTimestamp: number,
  endTimestamp: number,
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
 * Ingest a batch of streaming history records into Cloudflare D1 database.
 */
export async function batchIngestToCloudD1(records: any[]): Promise<{ success: boolean; processed: number }> {
  const url = `${CLOUD_API_URL}/api/vault/batch-ingest`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(records),
  });
  if (!res.ok) {
    throw new Error(`Failed batch ingestion to Cloudflare D1: ${res.statusText}`);
  }
  return res.json();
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

