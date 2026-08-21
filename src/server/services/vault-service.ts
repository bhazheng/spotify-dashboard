import { VaultStats, DateRangeFilter } from "@/shared/types";

const CLOUD_API_URL = process.env.NEXT_PUBLIC_CLOUD_API_URL || "http://127.0.0.1:8787";

export class VaultService {
  /**
   * Health check for Local/Remote Cloudflare D1 + R2 worker service
   */
  static async checkCloudHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${CLOUD_API_URL}/api/health`, { method: "GET" });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Query aggregated statistics from Local/Remote Cloudflare D1 (SQL Engine)
   */
  static async getD1Stats(
    startTimestamp: number = 0,
    endTimestamp: number = Date.now(),
    sortBy: "plays" | "ms" = "ms"
  ): Promise<any | null> {
    try {
      const url = `${CLOUD_API_URL}/api/vault/stats?start=${startTimestamp}&end=${endTimestamp}&sortBy=${sortBy}`;
      const res = await fetch(url, { method: "GET" });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.error("[VaultService] D1 stats query error:", e);
      return null;
    }
  }

  /**
   * Query artist deep dive details from Local/Remote D1 SQL
   */
  static async getD1ArtistDetail(artistName: string): Promise<any | null> {
    try {
      const encoded = encodeURIComponent(artistName);
      const url = `${CLOUD_API_URL}/api/vault/artist/${encoded}`;
      const res = await fetch(url, { method: "GET" });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.error("[VaultService] D1 artist query error:", e);
      return null;
    }
  }

  /**
   * Batch ingest playback records into Local/Remote D1
   */
  static async syncChunkToD1(records: any[]): Promise<boolean> {
    try {
      const url = `${CLOUD_API_URL}/api/vault/batch-ingest`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(records),
      });
      return res.ok;
    } catch (e) {
      console.error("[VaultService] D1 batch ingest error:", e);
      return false;
    }
  }

  /**
   * Push encrypted zip backup or raw artifact to Local/Remote Cloudflare R2
   */
  static async backupZipToR2(zipBlob: Blob): Promise<{ success: boolean; key?: string }> {
    try {
      const url = `${CLOUD_API_URL}/api/vault/backup-zip`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/zip" },
        body: zipBlob,
      });
      if (!res.ok) return { success: false };
      return await res.json();
    } catch (e) {
      console.error("[VaultService] R2 zip backup error:", e);
      return { success: false };
    }
  }

  /**
   * Save trained ML model weights to Local/Remote R2
   */
  static async saveModelToR2(modelName: string, modelBlob: ArrayBuffer): Promise<boolean> {
    try {
      const encoded = encodeURIComponent(modelName);
      const url = `${CLOUD_API_URL}/api/vault/model/${encoded}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: modelBlob,
      });
      return res.ok;
    } catch (e) {
      console.error("[VaultService] R2 model save error:", e);
      return false;
    }
  }

  /**
   * Load trained ML model weights from Local/Remote R2
   */
  static async loadModelFromR2(modelName: string): Promise<ArrayBuffer | null> {
    try {
      const encoded = encodeURIComponent(modelName);
      const url = `${CLOUD_API_URL}/api/vault/model/${encoded}`;
      const res = await fetch(url, { method: "GET" });
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch (e) {
      console.error("[VaultService] R2 model load error:", e);
      return null;
    }
  }
}
