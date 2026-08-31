import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface ContextCluster {
  id: number;
  name: string;
  description: string;
  icon: string;
  color: string;
  size: number;
  percentage: number;
  peakHour: number;
  topPlatform: string;
  topDay: string;
  sampleArtists: { name: string; count: number; imageUrl?: string }[];
  avgSessionMinutes: number;
  avgDurationSec: number;
  characteristics: {
    nightOwlScore: number;
    weekendAffinity: number;
    desktopRatio: number;
    mobileRatio: number;
  };
}

export interface ClusteringResult {
  totalAnalyzed: number;
  clusters: ContextCluster[];
  hourlyDistribution: { hour: number; label: string; count: number }[];
  dayDistribution: { day: string; count: number }[];
}

interface FeatureVector {
  hour: number;
  dayOfWeek: number;
  durationSec: number;
  isWeekend: number;
  artist: string;
  platformCategory: string;
  rawPlay: PlayLog;
}

const CLUSTER_METADATA = [
  { defaultName: "Deep Focus & Flow", defaultDesc: "High continuity, long desktop sessions during peak work hours.", icon: "Laptop", color: "bg-blue-500/20 text-blue-400 border border-blue-500/30" },
  { defaultName: "Nocturnal Odyssey", defaultDesc: "Late night exploration, immersive atmospheric listening.", icon: "Moon", color: "bg-purple-500/20 text-purple-400 border border-purple-500/30" },
  { defaultName: "Weekend Vitality", defaultDesc: "High energy, celebratory rotation during weekend leisure.", icon: "Sun", color: "bg-amber-500/20 text-amber-400 border border-amber-500/30" },
  { defaultName: "Daily Commute & Transit", defaultDesc: "Mobile bursts, dynamic track skipping and rapid pacing.", icon: "Music2", color: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" },
];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export class KMeansService {
  /**
   * Fast Multi-Dimensional Contextual Clustering with K-Means (k=4).
   */
  static runContextClustering(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    k: number = 4
  ): ClusteringResult {
    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;

    const vectors: FeatureVector[] = [];
    const hourlyCounts = new Array(24).fill(0);
    const dayCounts = new Array(7).fill(0);
    const dScratch = new Date();

    for (let i = 0; i < allPlays.length; i++) {
      const play = allPlays[i];
      const time = typeof play.ts === "number" ? play.ts : (Number(play.ts) || new Date(play.ts).getTime());

      if (hasRange && (time < rangeStart || time > rangeEnd)) continue;

      if (play.ms_played >= 10000) {
        dScratch.setTime(time);
        const hour = dScratch.getHours();
        const dayOfWeek = dScratch.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6 ? 1 : 0;

        const rawPlatform = (play.platform || "other").toLowerCase();
        let platformCategory = "other";
        if (rawPlatform.includes("mac") || rawPlatform.includes("win") || rawPlatform.includes("desktop") || rawPlatform.includes("web")) {
          platformCategory = "desktop";
        } else if (rawPlatform.includes("ios") || rawPlatform.includes("android") || rawPlatform.includes("phone")) {
          platformCategory = "mobile";
        }

        hourlyCounts[hour]++;
        dayCounts[dayOfWeek]++;

        vectors.push({
          hour,
          dayOfWeek,
          durationSec: Math.round(play.ms_played / 1000),
          isWeekend,
          artist: play.master_metadata_album_artist_name || "Unknown Artist",
          platformCategory,
          rawPlay: play,
        });
      }
    }

    if (vectors.length < k) {
      return {
        totalAnalyzed: vectors.length,
        clusters: [],
        hourlyDistribution: hourlyCounts.map((count, hour) => ({ hour, label: `${String(hour).padStart(2, "0")}:00`, count })),
        dayDistribution: dayCounts.map((count, day) => ({ day: DAY_NAMES[day], count })),
      };
    }

    const activeVectors = vectors.length > 2000 ? vectors.slice(-2000) : vectors;

    const numericalData = activeVectors.map((v) => [
      v.hour / 24,
      v.dayOfWeek / 7,
      Math.min(1, v.durationSec / 600),
      v.isWeekend,
      v.platformCategory === "desktop" ? 1 : 0,
    ]);

    let centroids: number[][] = [];
    const step = Math.floor(numericalData.length / k);
    for (let i = 0; i < k; i++) {
      centroids.push([...numericalData[i * step]]);
    }

    let assignments = new Array(numericalData.length).fill(0);
    const maxIterations = 15;

    for (let iter = 0; iter < maxIterations; iter++) {
      let changed = false;

      for (let i = 0; i < numericalData.length; i++) {
        let minDist = Infinity;
        let bestCluster = 0;

        for (let c = 0; c < k; c++) {
          const dist = euclideanDistance(numericalData[i], centroids[c]);
          if (dist < minDist) {
            minDist = dist;
            bestCluster = c;
          }
        }

        if (assignments[i] !== bestCluster) {
          assignments[i] = bestCluster;
          changed = true;
        }
      }

      if (!changed && iter > 0) break;

      const clusterSums: number[][] = Array.from({ length: k }, () => new Array(5).fill(0));
      const clusterCounts: number[] = new Array(k).fill(0);

      for (let i = 0; i < numericalData.length; i++) {
        const c = assignments[i];
        clusterCounts[c]++;
        for (let dim = 0; dim < 5; dim++) {
          clusterSums[c][dim] += numericalData[i][dim];
        }
      }

      for (let c = 0; c < k; c++) {
        if (clusterCounts[c] > 0) {
          for (let dim = 0; dim < 5; dim++) {
            centroids[c][dim] = clusterSums[c][dim] / clusterCounts[c];
          }
        }
      }
    }

    const clusters: ContextCluster[] = [];

    for (let c = 0; c < k; c++) {
      const clusterVectors = activeVectors.filter((_, idx) => assignments[idx] === c);
      if (clusterVectors.length === 0) continue;

      const artistCounts: Record<string, { count: number; imageUrl?: string }> = {};
      const dayHourCounts = new Array(24).fill(0);
      const dayClusterCounts = new Array(7).fill(0);
      const platformCounts: Record<string, number> = {};
      let totalDuration = 0;
      let weekendCount = 0;
      let nightCount = 0;
      let desktopCount = 0;
      let mobileCount = 0;

      clusterVectors.forEach((v) => {
        if (!artistCounts[v.artist]) {
          artistCounts[v.artist] = { count: 0, imageUrl: v.rawPlay.album_image_url };
        }
        artistCounts[v.artist].count++;
        if (!artistCounts[v.artist].imageUrl && v.rawPlay.album_image_url) {
          artistCounts[v.artist].imageUrl = v.rawPlay.album_image_url;
        }

        platformCounts[v.platformCategory] = (platformCounts[v.platformCategory] || 0) + 1;
        dayHourCounts[v.hour]++;
        dayClusterCounts[v.dayOfWeek]++;
        totalDuration += v.durationSec;
        if (v.isWeekend) weekendCount++;
        if (v.hour >= 22 || v.hour < 5) nightCount++;
        if (v.platformCategory === "desktop") desktopCount++;
        if (v.platformCategory === "mobile") mobileCount++;
      });

      let peakHour = 0, maxHourCount = 0;
      dayHourCounts.forEach((count, h) => {
        if (count > maxHourCount) { maxHourCount = count; peakHour = h; }
      });

      let topDayIdx = 0, maxDayCount = 0;
      dayClusterCounts.forEach((count, d) => {
        if (count > maxDayCount) { maxDayCount = count; topDayIdx = d; }
      });

      let topPlatform = "desktop", maxPlatCount = 0;
      Object.entries(platformCounts).forEach(([plat, count]) => {
        if (count > maxPlatCount) { maxPlatCount = count; topPlatform = plat; }
      });

      const topArtists = Object.entries(artistCounts)
        .map(([name, val]) => ({ name, count: val.count, imageUrl: val.imageUrl }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      const size = clusterVectors.length;
      const percentage = Math.round((size / vectors.length) * 100);
      const meta = CLUSTER_METADATA[c % CLUSTER_METADATA.length];

      clusters.push({
        id: c + 1,
        name: meta.defaultName,
        description: meta.defaultDesc,
        icon: meta.icon,
        color: meta.color,
        size,
        percentage,
        peakHour,
        topPlatform,
        topDay: DAY_NAMES[topDayIdx],
        sampleArtists: topArtists,
        avgSessionMinutes: Math.round((totalDuration / 60) / Math.max(1, size / 8)),
        avgDurationSec: Math.round(totalDuration / size),
        characteristics: {
          nightOwlScore: Math.round((nightCount / size) * 100),
          weekendAffinity: Math.round((weekendCount / size) * 100),
          desktopRatio: Math.round((desktopCount / size) * 100),
          mobileRatio: Math.round((mobileCount / size) * 100),
        },
      });
    }

    clusters.sort((a, b) => b.size - a.size);

    return {
      totalAnalyzed: vectors.length,
      clusters,
      hourlyDistribution: hourlyCounts.map((count, hour) => ({ hour, label: `${String(hour).padStart(2, "0")}:00`, count })),
      dayDistribution: dayCounts.map((count, day) => ({ day: DAY_NAMES[day], count })),
    };
  }
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}
