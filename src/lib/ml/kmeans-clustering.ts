import { getVaultDB } from "../vault-db";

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
    nightOwlScore: number; // 0-100
    weekendAffinity: number; // 0-100
    desktopRatio: number; // 0-100
    mobileRatio: number; // 0-100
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
  dayOfWeek: number; // 0-6 (Sun-Sat)
  isWeekend: boolean;
  platformCategory: "desktop" | "mobile" | "embedded";
  artist: string;
  durationSec: number;
  timestamp: number;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Performs K-Means clustering across listening plays to discover lifestyle & mood archetypes.
 */
export async function runContextClustering(k: number = 4): Promise<ClusteringResult> {
  const db = await getVaultDB();
  const tx = db.transaction(["plays", "tracks"], "readonly");
  const playStore = tx.objectStore("plays");
  const trackStore = tx.objectStore("tracks");

  const vectors: RawPlayVector[] = [];
  const trackCache = new Map<string, string>();

  const hourlyCounts = new Array(24).fill(0);
  const dayCounts = new Array(7).fill(0);

  let cursor = await playStore.openCursor();
  while (cursor) {
    const play = cursor.value;
    if (play.msPlayed >= 30000) {
      let artist = trackCache.get(play.trackUri);
      if (!artist) {
        const t = await trackStore.get(play.trackUri);
        if (t) {
          artist = t.artist;
          trackCache.set(play.trackUri, artist);
        }
      }

      if (artist) {
        const d = new Date(play.timestamp);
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
          durationSec: Math.round(play.msPlayed / 1000),
          timestamp: play.timestamp,
        });
      }
    }
    cursor = await cursor.continue();
  }

  if (vectors.length === 0) {
    return {
      totalAnalyzed: 0,
      clusters: [],
      hourlyDistribution: [],
      dayDistribution: [],
    };
  }

  // Feature vectorization:
  // [hour_sin, hour_cos, is_weekend (0 or 1), is_desktop (0 or 1), is_mobile (0 or 1)]
  const featureMatrix = vectors.map((v) => {
    const hourRad = (v.hour * 2 * Math.PI) / 24;
    return [
      Math.sin(hourRad),
      Math.cos(hourRad),
      v.isWeekend ? 1.0 : 0.0,
      v.platformCategory === "desktop" ? 1.0 : 0.0,
      v.platformCategory === "mobile" ? 1.0 : 0.0,
    ];
  });

  // Simple, deterministic K-Means implementation
  const numClusters = Math.min(k, 5);
  // Pick k initial centroids spread across typical patterns (Morning, Afternoon, Evening, Late Night)
  let centroids: number[][] = [
    [Math.sin((9 * 2 * Math.PI) / 24), Math.cos((9 * 2 * Math.PI) / 24), 0, 1, 0],   // Work morning
    [Math.sin((15 * 2 * Math.PI) / 24), Math.cos((15 * 2 * Math.PI) / 24), 0, 1, 0], // Focus afternoon
    [Math.sin((20 * 2 * Math.PI) / 24), Math.cos((20 * 2 * Math.PI) / 24), 0, 0, 1], // Evening mobile
    [Math.sin((1 * 2 * Math.PI) / 24), Math.cos((1 * 2 * Math.PI) / 24), 1, 0, 1],   // Late night weekend
  ].slice(0, numClusters);

  let clusterAssignments = new Array(featureMatrix.length).fill(0);

  // Run up to 15 iterations
  for (let iter = 0; iter < 15; iter++) {
    // 1. Assign points to nearest centroid
    for (let i = 0; i < featureMatrix.length; i++) {
      const pt = featureMatrix[i];
      let minDist = Infinity;
      let closestCluster = 0;

      for (let c = 0; c < centroids.length; c++) {
        const centroid = centroids[c];
        let distSq = 0;
        for (let dim = 0; dim < pt.length; dim++) {
          distSq += (pt[dim] - centroid[dim]) ** 2;
        }
        if (distSq < minDist) {
          minDist = distSq;
          closestCluster = c;
        }
      }
      clusterAssignments[i] = closestCluster;
    }

    // 2. Recompute centroids
    const newCentroids = Array.from({ length: numClusters }, () => new Array(5).fill(0));
    const counts = new Array(numClusters).fill(0);

    for (let i = 0; i < featureMatrix.length; i++) {
      const c = clusterAssignments[i];
      counts[c]++;
      for (let dim = 0; dim < 5; dim++) {
        newCentroids[c][dim] += featureMatrix[i][dim];
      }
    }

    for (let c = 0; c < numClusters; c++) {
      if (counts[c] > 0) {
        for (let dim = 0; dim < 5; dim++) {
          newCentroids[c][dim] /= counts[c];
        }
      } else {
        newCentroids[c] = centroids[c];
      }
    }
    centroids = newCentroids;
  }

  // Aggregate cluster stats & build meaningful archetype metadata
  const clusterBuckets: RawPlayVector[][] = Array.from({ length: numClusters }, () => []);
  for (let i = 0; i < vectors.length; i++) {
    clusterBuckets[clusterAssignments[i]].push(vectors[i]);
  }

  const archetypes = [
    {
      name: "Deep Focus & Work",
      desc: "Primarily desktop, daytime listening with long sessions during coding/work.",
      icon: "Code",
      color: "text-blue-400 bg-blue-500/10 border-blue-500/30",
    },
    {
      name: "Late Night Melancholy",
      desc: "Midnight to early morning sessions with relaxed, intimate acoustics.",
      icon: "Moon",
      color: "text-purple-400 bg-purple-500/10 border-purple-500/30",
    },
    {
      name: "Daily Commute & Movement",
      desc: "Peak morning & evening mobile playback during transit and daily routines.",
      icon: "Car",
      color: "text-amber-400 bg-amber-500/10 border-amber-500/30",
    },
    {
      name: "Weekend Recharge",
      desc: "Unwind playlists and leisure favorites on weekends across all devices.",
      icon: "Sparkles",
      color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    },
    {
      name: "High Energy Vibes",
      desc: "Fast-paced, upbeat selections driving workout and intense sessions.",
      icon: "Zap",
      color: "text-rose-400 bg-rose-500/10 border-rose-500/30",
    },
  ];

  const clusters: ContextCluster[] = clusterBuckets
    .map((bucket, idx) => {
      if (bucket.length === 0) return null;

      const hourHist = new Array(24).fill(0);
      const dayHist = new Array(7).fill(0);
      const artistMap: Record<string, number> = {};
      let desktopCount = 0;
      let mobileCount = 0;
      let totalDuration = 0;
      let nightPlays = 0;
      let weekendPlays = 0;

      for (const p of bucket) {
        hourHist[p.hour]++;
        dayHist[p.dayOfWeek]++;
        artistMap[p.artist] = (artistMap[p.artist] || 0) + 1;
        totalDuration += p.durationSec;
        if (p.platformCategory === "desktop") desktopCount++;
        if (p.platformCategory === "mobile") mobileCount++;
        if (p.hour >= 22 || p.hour <= 4) nightPlays++;
        if (p.isWeekend) weekendPlays++;
      }

      let peakHour = 0;
      let maxHourCount = 0;
      hourHist.forEach((cnt, hr) => {
        if (cnt > maxHourCount) {
          maxHourCount = cnt;
          peakHour = hr;
        }
      });

      let peakDay = 0;
      let maxDayCount = 0;
      dayHist.forEach((cnt, d) => {
        if (cnt > maxDayCount) {
          maxDayCount = cnt;
          peakDay = d;
        }
      });

      const topArtists = Object.entries(artistMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));

      const archetype = archetypes[idx % archetypes.length];

      return {
        id: idx,
        name: archetype.name,
        description: archetype.desc,
        icon: archetype.icon,
        color: archetype.color,
        size: bucket.length,
        percentage: Math.round((bucket.length / vectors.length) * 1000) / 10,
        peakHour,
        topPlatform: desktopCount >= mobileCount ? "Desktop (Windows/Mac)" : "Mobile (Android/iOS)",
        topDay: DAY_NAMES[peakDay],
        sampleArtists: topArtists,
        avgSessionMinutes: Math.round((bucket.length * 3.5) / 10), // estimate session cluster
        avgDurationSec: Math.round(totalDuration / bucket.length),
        characteristics: {
          nightOwlScore: Math.round((nightPlays / bucket.length) * 100),
          weekendAffinity: Math.round((weekendPlays / bucket.length) * 100),
          desktopRatio: Math.round((desktopCount / bucket.length) * 100),
          mobileRatio: Math.round((mobileCount / bucket.length) * 100),
        },
      };
    })
    .filter(Boolean) as ContextCluster[];

  clusters.sort((a, b) => b.size - a.size);

  const hourlyDistribution = hourlyCounts.map((count, hour) => {
    const ampm = hour >= 12 ? "PM" : "AM";
    const displayHour = hour % 12 || 12;
    return {
      hour,
      label: `${displayHour} ${ampm}`,
      count,
    };
  });

  const dayDistribution = dayCounts.map((count, dayIdx) => ({
    day: DAY_NAMES[dayIdx],
    count,
  }));

  return {
    totalAnalyzed: vectors.length,
    clusters,
    hourlyDistribution,
    dayDistribution,
  };
}
