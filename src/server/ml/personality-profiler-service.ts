import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface ArchetypeDimension {
  name: string;
  leftLabel: string;
  rightLabel: string;
  score: number; // 0 to 100 (0 = extreme left, 100 = extreme right)
  description: string;
}

export interface PersonalityProfile {
  archetypeTitle: string;
  archetypeBadge: string;
  tagline: string;
  summary: string;
  dominantTraits: string[];
  dimensions: ArchetypeDimension[];
  musicSignature: {
    topDecade: string;
    loyaltyRate: number; // % repeat plays on top 10% artists
    nocturnalRatio: number; // % plays between 21:00 - 05:00
    skipTolerance: number; // % completion rate
    sessionEnduranceMins: number; // avg session length
  };
}

export class PersonalityProfilerService {
  /**
   * Multi-dimensional psychological audio profiler (MBTI-style musical classification).
   */
  static runProfiling(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): PersonalityProfile {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return time >= start && time <= end;
      });
    }

    if (plays.length === 0) {
      return this.getDefaultProfile();
    }

    const artistCounts = new Map<string, number>();
    const trackCounts = new Map<string, number>();
    const hourCounts = new Array(24).fill(0);
    const dayCounts = new Array(7).fill(0);

    let totalPlays = 0;
    let completedPlays = 0;
    let skippedPlays = 0;
    let nocturnalPlays = 0;
    let totalMs = 0;

    const dScratch = new Date();

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      if (p.ms_played < 10000) continue;

      totalPlays++;
      totalMs += p.ms_played;

      const artist = p.master_metadata_album_artist_name || "";
      if (artist) artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);

      const track = p.master_metadata_track_name || "";
      if (track) trackCounts.set(track, (trackCounts.get(track) || 0) + 1);

      const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
      dScratch.setTime(time);
      const hr = dScratch.getHours();
      const day = dScratch.getDay();
      hourCounts[hr]++;
      dayCounts[day]++;

      if (hr >= 21 || hr <= 5) nocturnalPlays++;

      const r = (p.reason_end || "").toLowerCase();
      if (r === "trackdone" || p.ms_played >= 30000) completedPlays++;
      if (r === "fwdbtn" || (p.ms_played < 30000 && r !== "trackdone")) skippedPlays++;
    }

    if (totalPlays === 0) return this.getDefaultProfile();

    // 1. Loyalty Score (Concentration of top 5 artists over all plays)
    const sortedArtists = Array.from(artistCounts.values()).sort((a, b) => b - a);
    const top5Plays = sortedArtists.slice(0, 5).reduce((a, b) => a + b, 0);
    const loyaltyScore = Math.min(100, Math.round((top5Plays / totalPlays) * 100));

    // 2. Nocturnal Score (0 = Daywalker, 100 = Midnight Phantom)
    const nocturnalScore = Math.min(100, Math.round((nocturnalPlays / totalPlays) * 100));

    // 3. Completion / Patience Score (0 = Restless Skipper, 100 = Deep Meditator)
    const patienceScore = Math.min(100, Math.round((completedPlays / Math.max(1, completedPlays + skippedPlays)) * 100));

    // 4. Variety / Discovery Score (Unique tracks per 100 plays)
    const uniqueTrackRatio = Math.min(100, Math.round((trackCounts.size / totalPlays) * 100));

    // Determine Archetype Archetype
    let archetypeTitle = "The Sonic Alchemist";
    let archetypeBadge = "BALANCED ADVENTURER";
    let tagline = "Constantly synthesizing familiar comforts with bold musical discoveries.";
    let summary = "You possess a well-balanced acoustic palate, alternating between trusted staples and unexpected soundscapes depending on your mood.";

    if (loyaltyScore >= 60 && nocturnalScore >= 50) {
      archetypeTitle = "The Midnight Devotee";
      archetypeBadge = "LOYAL NIGHT-OWL";
      tagline = "Deep, repetitive listening under the cover of darkness.";
      summary = "You build intimate, lasting bonds with a tight circle of artists, frequently looping full records during nocturnal focus hours.";
    } else if (uniqueTrackRatio >= 55 && patienceScore <= 60) {
      archetypeTitle = "The Hyper-Genre Nomad";
      archetypeBadge = "SONIC EXPLORER";
      tagline = "Fast-paced exploration across eclectic catalogs.";
      summary = "You treat Spotify like an endless auditory banquet. You skim through playlists rapidly, hunting for that single spark of novel euphoria.";
    } else if (patienceScore >= 80 && loyaltyScore >= 50) {
      archetypeTitle = "The Album Purist";
      archetypeBadge = "DEEP IMMERSION";
      tagline = "Patient, full-length narrative appreciation.";
      summary = "You respect the artist's holistic vision. You rarely hit the skip button and prefer consuming long-form releases in uninterrupted sequence.";
    } else if (nocturnalScore <= 25 && patienceScore >= 70) {
      archetypeTitle = "The Daylight Connoisseur";
      archetypeBadge = "DIURNAL HARMONIST";
      tagline = "Energizing soundtracks calibrated for daylight rhythm.";
      summary = "Your listening fuels your daytime flow, balancing focus, vitality, and upbeat harmonic clarity across daily rituals.";
    } else if (loyaltyScore >= 70) {
      archetypeTitle = "The Monolithic Loyalist";
      archetypeBadge = "ARTIST CHAMPION";
      tagline = "Fiercely committed to your defining musical pantheon.";
      summary = "When you find an artist you love, they become part of your personal identity. You rarely stray far from your core rotation.";
    }

    const dominantTraits: string[] = [];
    if (loyaltyScore > 50) dominantTraits.push("High Artist Loyalty");
    else dominantTraits.push("Eclectic Breadth");

    if (nocturnalScore > 40) dominantTraits.push("Nocturnal Metabolism");
    else dominantTraits.push("Daylight Flow");

    if (patienceScore > 75) dominantTraits.push("High Track Completion");
    else dominantTraits.push("Rapid Skimmer");

    const dimensions: ArchetypeDimension[] = [
      {
        name: "Discovery vs Loyalty",
        leftLabel: "Broad Explorer",
        rightLabel: "Fierce Loyalist",
        score: loyaltyScore,
        description: loyaltyScore > 50 ? `${loyaltyScore}% of your streams belong to your top rotations.` : `You spread your listening widely across diverse artists.`,
      },
      {
        name: "Circadian Rhythm",
        leftLabel: "Daylight Focus",
        rightLabel: "Midnight Phantom",
        score: nocturnalScore,
        description: nocturnalScore > 40 ? `${nocturnalScore}% of sessions happen in late night hours.` : `Your primary listening occurs during active daytime hours.`,
      },
      {
        name: "Listening Discipline",
        leftLabel: "Restless Skipper",
        rightLabel: "Patient Purist",
        score: patienceScore,
        description: patienceScore > 70 ? `${patienceScore}% completion rate with minimal track skipping.` : `You skip decisively when a song doesn't immediately resonate.`,
      },
      {
        name: "Track Repeat Factor",
        leftLabel: "One-Off Glancer",
        rightLabel: "Obsessive Looper",
        score: Math.min(100, Math.round((1 - trackCounts.size / totalPlays) * 100)),
        description: `Measures how often you re-play identical songs versus exploring unplayed catalog.`,
      },
    ];

    return {
      archetypeTitle,
      archetypeBadge,
      tagline,
      summary,
      dominantTraits,
      dimensions,
      musicSignature: {
        topDecade: "2020s",
        loyaltyRate: loyaltyScore,
        nocturnalRatio: nocturnalScore,
        skipTolerance: patienceScore,
        sessionEnduranceMins: Math.round(totalMs / totalPlays / 60000) || 4,
      },
    };
  }

  private static getDefaultProfile(): PersonalityProfile {
    return {
      archetypeTitle: "The Sonic Explorer",
      archetypeBadge: "MODERN LISTENER",
      tagline: "Eclectic acoustic journey across musical boundaries.",
      summary: "Your listening journey is balanced across multiple styles and habits.",
      dominantTraits: ["Eclectic Palette", "Balanced Flow"],
      dimensions: [
        { name: "Discovery vs Loyalty", leftLabel: "Broad Explorer", rightLabel: "Fierce Loyalist", score: 50, description: "Balanced exploration" },
        { name: "Circadian Rhythm", leftLabel: "Daylight Focus", rightLabel: "Midnight Phantom", score: 50, description: "Even daily distribution" },
      ],
      musicSignature: {
        topDecade: "2020s",
        loyaltyRate: 50,
        nocturnalRatio: 30,
        skipTolerance: 80,
        sessionEnduranceMins: 4,
      },
    };
  }
}
