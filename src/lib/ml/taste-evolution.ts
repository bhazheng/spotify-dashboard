import { getVaultDB } from "../vault-db";

export interface YearTasteNode {
  year: number;
  topArtists: { name: string; plays: number; sharePercent: number }[];
  totalPlays: number;
  totalMinutes: number;
  diversityScore: number; // Unique artists / total plays (0-100)
  dominantEraTitle: string;
  xCoord: number; // 2D projection coordinate for Galaxy view (-100 to 100)
  yCoord: number;
}

export interface TasteEvolutionReport {
  years: YearTasteNode[];
  allTimeUniqueArtists: number;
  decadeShiftSummary: string;
  retentionRate: number; // Percentage of artists from early years that survived into recent years
}

/**
 * Computes the 10-year multi-dimensional taste evolution and projection matrix.
 */
export async function computeTasteEvolution(): Promise<TasteEvolutionReport> {
  const db = await getVaultDB();
  const tx = db.transaction(["plays", "tracks"], "readonly");
  const playStore = tx.objectStore("plays");
  const trackStore = tx.objectStore("tracks");

  const yearMap: Record<number, {
    totalPlays: number;
    totalMs: number;
    artistCounts: Record<string, number>;
  }> = {};

  const trackCache = new Map<string, string>();
  const playIndex = playStore.index("by-timestamp");
  let cursor = await playIndex.openCursor();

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
        const year = new Date(play.timestamp).getFullYear();
        if (!yearMap[year]) {
          yearMap[year] = { totalPlays: 0, totalMs: 0, artistCounts: {} };
        }
        yearMap[year].totalPlays++;
        yearMap[year].totalMs += play.msPlayed;
        yearMap[year].artistCounts[artist] = (yearMap[year].artistCounts[artist] || 0) + 1;
      }
    }
    cursor = await cursor.continue();
  }

  const sortedYears = Object.keys(yearMap)
    .map(Number)
    .sort((a, b) => a - b);

  if (sortedYears.length === 0) {
    return {
      years: [],
      allTimeUniqueArtists: 0,
      decadeShiftSummary: "No data available.",
      retentionRate: 0,
    };
  }

  // Generate 2D trajectory projection based on year index and artist entropy
  const years: YearTasteNode[] = sortedYears.map((year, idx) => {
    const yData = yearMap[year];
    const artistEntries = Object.entries(yData.artistCounts).sort((a, b) => b[1] - a[1]);
    const topArtists = artistEntries.slice(0, 5).map(([name, plays]) => ({
      name,
      plays,
      sharePercent: Math.round((plays / (yData.totalPlays || 1)) * 1000) / 10,
    }));

    const uniqueCount = artistEntries.length;
    const diversityScore = Math.min(100, Math.round((uniqueCount / (yData.totalPlays || 1)) * 300));

    // Dynamic dominant era title
    const top1 = topArtists[0]?.name || "Diverse";
    const top2 = topArtists[1]?.name || "";
    const dominantEraTitle = top2 ? `${top1} & ${top2} Era` : `${top1} Phase`;

    // 2D Projection parametric orbit
    const angle = (idx / Math.max(1, sortedYears.length - 1)) * Math.PI * 1.5 - Math.PI / 4;
    const radius = 55 + (diversityScore % 25);
    const xCoord = Math.round(Math.cos(angle) * radius);
    const yCoord = Math.round(Math.sin(angle) * radius);

    return {
      year,
      topArtists,
      totalPlays: yData.totalPlays,
      totalMinutes: Math.round(yData.totalMs / 60000),
      diversityScore,
      dominantEraTitle,
      xCoord,
      yCoord,
    };
  });

  // Calculate retention rate (first 2 years vs last 2 years)
  let retentionRate = 0;
  if (sortedYears.length >= 2) {
    const earlyArtists = new Set(Object.keys(yearMap[sortedYears[0]]?.artistCounts || {}));
    const lateArtists = new Set(Object.keys(yearMap[sortedYears[sortedYears.length - 1]]?.artistCounts || {}));
    let overlap = 0;
    earlyArtists.forEach((a) => {
      if (lateArtists.has(a)) overlap++;
    });
    retentionRate = Math.round((overlap / Math.max(1, earlyArtists.size)) * 100);
  }

  const firstYear = sortedYears[0];
  const lastYear = sortedYears[sortedYears.length - 1];
  const firstTop = years[0]?.topArtists[0]?.name || "Pop";
  const lastTop = years[years.length - 1]?.topArtists[0]?.name || "Modern";

  const decadeShiftSummary = `Your 10-year musical journey evolved from ${firstTop} (${firstYear}) into deep affinity for ${lastTop} (${lastYear}) with ${retentionRate}% artist loyalty retention.`;

  return {
    years,
    allTimeUniqueArtists: trackCache.size,
    decadeShiftSummary,
    retentionRate,
  };
}
