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
  sampleArtists: { name: string; count: number }[];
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

interface RawPlayVector {
  hour: number;
  dayOfWeek: number;
  isWeekend: boolean;
  platformCategory: "desktop" | "mobile" | "embedded";
  artist: string;
  durationSec: number;
  timestamp: number;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export class KMeansService {
  /**
   * Server-Side K-Means clustering discovering lifestyle & mood archetypes.
   */
  static runContextClustering(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    k: number = 4
  ): ClusteringResult {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = new Date(p.ts).getTime();
        return time >= start && time <= end;
      });
    }

    const vectors: RawPlayVector[] = [];
    const hourlyCounts = new Array(24).fill(0);
    const dayCounts = new Array(7).fill(0);

    for (let i = 0; i < plays.length; i++) {
      const play = plays[i];
      if (play.ms_played >= 30000) {
        const artist = play.master_metadata_album_artist_name || "";
        if (artist) {
          const d = new Date(play.ts);
          const hour = d.getHours();
          const day = d.getDay();

          hourlyCounts[hour]++;
          dayCounts[day]++;

          const platStr = (play.platform || "").toLowerCase();
          let platformCategory: "desktop" | "mobile" | "embedded" = "desktop";
          if (platStr.includes("android") || platStr.includes("ios") || platStr.includes("iphone")) {
            platformCategory = "mobile";
          } else if (platStr.includes("windows") || platStr.includes("os x") || platStr.includes("mac") || platStr.includes("web")) {
            platformCategory = "desktop";
          } else {
            platformCategory = "embedded";
          }

          vectors.push({
            hour,
            dayOfWeek: day,
            isWeekend: day === 0 || day === 6,
            platformCategory,
            artist,
            durationSec: Math.round(play.ms_played / 1000),
            timestamp: d.getTime(),
          });
        }
      }
    }

    if (vectors.length < 10) {
      return {
        totalAnalyzed: vectors.length,
        clusters: [],
        hourlyDistribution: hourlyCounts.map((count, hour) => ({ hour, label: `${String(hour).padStart(2, "0")}:00`, count })),
        dayDistribution: dayCounts.map((count, day) => ({ day: DAY_NAMES[day], count })),
      };
    }

    // Convert to normalized numeric features [0-1]
    const features: number[][] = vectors.map((v) => [
      v.hour / 23,
      v.dayOfWeek / 6,
      v.isWeekend ? 1.0 : 0.0,
      v.platformCategory === "mobile" ? 1.0 : 0.0,
      v.platformCategory === "desktop" ? 1.0 : 0.0,
      Math.min(v.durationSec / 600, 1.0),
    ]);

    // K-Means algorithm execution on server
    const numClusters = Math.min(k, features.length);
    let centroids: number[][] = [];
    const step = Math.floor(features.length / numClusters);
    for (let i = 0; i < numClusters; i++) {
      centroids.push([...features[i * step]]);
    }

    let assignments = new Array(features.length).fill(0);
    const MAX_ITERATIONS = 20;

    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      let changed = false;
      for (let i = 0; i < features.length; i++) {
        let minDist = Infinity;
        let bestCluster = 0;
        for (let c = 0; c < numClusters; c++) {
          const dist = euclideanDistance(features[i], centroids[c]);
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
      if (!changed) break;

      const clusterSums = Array.from({ length: numClusters }, () => new Array(features[0].length).fill(0));
      const clusterCounts = new Array(numClusters).fill(0);

      for (let i = 0; i < features.length; i++) {
        const c = assignments[i];
        clusterCounts[c]++;
        for (let f = 0; f < features[i].length; f++) {
          clusterSums[c][f] += features[i][f];
        }
      }

      for (let c = 0; c < numClusters; c++) {
        if (clusterCounts[c] > 0) {
          for (let f = 0; f < centroids[c].length; f++) {
            centroids[c][f] = clusterSums[c][f] / clusterCounts[c];
          }
        }
      }
    }

    // Cluster Profiling & Archetype Labeling
    const clusters: ContextCluster[] = [];
    const CLUSTER_METADATA = [
      { defaultName: "Deep Focus & Flow", defaultDesc: "Workday desktop sessions during peak productivity hours.", icon: "Briefcase", color: "#8ec07c" },
      { defaultName: "Late Night Luminescence", defaultDesc: "Nocturnal listening with longer track durations and immersive soundscapes.", icon: "Moon", color: "#d3869b" },
      { defaultName: "Weekend Wanderer", defaultDesc: "Mobile-driven casual sessions on weekend afternoons.", icon: "Compass", color: "#fabd2f" },
      { defaultName: "Daily Commute Pulse", defaultDesc: "Morning & evening transition periods, fast-paced playlists.", icon: "Zap", color: "#fe8019" },
    ];

    for (let c = 0; c < numClusters; c++) {
      const clusterVectors: RawPlayVector[] = [];
      for (let i = 0; i < vectors.length; i++) {
        if (assignments[i] === c) clusterVectors.push(vectors[i]);
      }
      if (clusterVectors.length === 0) continue;

      const artistCounts: Record<string, number> = {};
      const platformCounts: Record<string, number> = {};
      const dayHourCounts = new Array(24).fill(0);
      const dayClusterCounts = new Array(7).fill(0);
      let totalDuration = 0;
      let weekendCount = 0;
      let nightCount = 0;
      let desktopCount = 0;
      let mobileCount = 0;

      clusterVectors.forEach((v) => {
        artistCounts[v.artist] = (artistCounts[v.artist] || 0) + 1;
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
        .map(([name, count]) => ({ name, count }))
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
