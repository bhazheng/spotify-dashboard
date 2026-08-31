import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface EraMigrationNode {
  year: string;
  topArtists: { name: string; share: number; plays: number }[];
  soundDominance: string;
  diversityIndex: number;
}

export class GenreMigrationService {
  /**
   * Server-Side Tectonic Shift & Music Identity Migration analysis.
   */
  static runGenreMigration(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): EraMigrationNode[] {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return time >= start && time <= end;
      });
    }

    const dScratch = new Date();
    const yearMap = new Map<string, { artistCounts: Record<string, number>; totalPlays: number }>();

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
      let entry = yearMap.get(year);
      if (!entry) {
        entry = { artistCounts: {}, totalPlays: 0 };
        yearMap.set(year, entry);
      }
      entry.artistCounts[artist] = (entry.artistCounts[artist] || 0) + 1;
      entry.totalPlays++;
    }

    const sortedYears = Array.from(yearMap.keys()).sort();
    const eras: EraMigrationNode[] = [];

    sortedYears.forEach((year) => {
      const entry = yearMap.get(year)!;
      if (entry.totalPlays < 15) return;

      const sortedArtists = Object.entries(entry.artistCounts)
        .map(([name, count]) => ({
          name,
          plays: count,
          share: Math.round((count / entry.totalPlays) * 100),
        }))
        .sort((a, b) => b.plays - a.plays)
        .slice(0, 4);

      const uniqueArtists = Object.keys(entry.artistCounts).length;
      const diversity = Math.min(100, Math.round((uniqueArtists / entry.totalPlays) * 100 * 2.5));

      const sound = sortedArtists.length > 0
        ? `${sortedArtists[0].name}-dominant Era`
        : "Eclectic Phase";

      eras.push({
        year,
        topArtists: sortedArtists,
        soundDominance: sound,
        diversityIndex: diversity,
      });
    });

    return eras;
  }
}
