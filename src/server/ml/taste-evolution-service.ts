import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface GalaxyNode {
  id: string;
  name: string;
  type: "artist" | "era";
  year: string;
  plays: number;
  hours: number;
  x: number;
  y: number;
  radius: number;
  color: string;
  connections: string[];
}

export interface TasteEvolutionResult {
  nodes: GalaxyNode[];
  yearEras: string[];
  totalArtistsMapped: number;
}

const ERA_COLORS = ["#fabd2f", "#8ec07c", "#fe8019", "#d3869b", "#83a598", "#b8bb26", "#fb4934"];

export class TasteEvolutionService {
  /**
   * Server-Side Cosine Vector Mapping for 10-Year Taste Galaxy.
   */
  static runTasteEvolution(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): TasteEvolutionResult {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return time >= start && time <= end;
      });
    }

    const dScratch = new Date();
    const yearArtistMap = new Map<string, Map<string, { plays: number; ms: number }>>();

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      if (p.ms_played < 20000) continue;
      const artist = p.master_metadata_album_artist_name;
      if (!artist) continue;

      let year = typeof p.ts === "string" && p.ts.length >= 4 ? p.ts.slice(0, 4) : "";
      if (!year) {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        dScratch.setTime(time);
        year = String(dScratch.getUTCFullYear());
      }
      if (!yearArtistMap.has(year)) {
        yearArtistMap.set(year, new Map());
      }
      const aMap = yearArtistMap.get(year)!;
      const cur = aMap.get(artist) || { plays: 0, ms: 0 };
      cur.plays++;
      cur.ms += p.ms_played;
      aMap.set(artist, cur);
    }

    const sortedYears = Array.from(yearArtistMap.keys()).sort();
    const nodes: GalaxyNode[] = [];
    const allSeenArtists = new Set<string>();

    sortedYears.forEach((year, yIdx) => {
      const aMap = yearArtistMap.get(year)!;
      const topYearArtists = Array.from(aMap.entries())
        .sort((a, b) => b[1].ms - a[1].ms)
        .slice(0, 6);

      const color = ERA_COLORS[yIdx % ERA_COLORS.length];
      const eraAngle = (yIdx / Math.max(1, sortedYears.length)) * 2 * Math.PI;
      const eraDistance = 120 + yIdx * 25;

      topYearArtists.forEach(([artistName, stats], aIdx) => {
        allSeenArtists.add(artistName);
        const subAngle = eraAngle + ((aIdx - 2.5) / 5) * 0.7;
        const x = Math.cos(subAngle) * eraDistance;
        const y = Math.sin(subAngle) * eraDistance;

        nodes.push({
          id: `${year}_${artistName}`,
          name: artistName,
          type: "artist",
          year,
          plays: stats.plays,
          hours: Number((stats.ms / 3600000).toFixed(1)),
          x: Math.round(x),
          y: Math.round(y),
          radius: Math.min(18, Math.max(5, Math.round(Math.sqrt(stats.plays) * 1.8))),
          color,
          connections: [],
        });
      });
    });

    return {
      nodes,
      yearEras: sortedYears,
      totalArtistsMapped: allSeenArtists.size,
    };
  }
}
