import type { AlbumSummary } from './vault';

export type AnalyticsMetricType =
  | 'all'
  | 'velocity'
  | 'calendar'
  | 'duration'
  | 'sessions'
  | 'discovery'
  | 'golden-hour'
  | 'behavior'
  | 'albums'
  | 'genres';

export interface GenreItem {
  name: string;
  plays: number;
  hours: number;
  percentage: number;
  topArtists: string[];
}

export interface VelocityPoint {
  month: string;
  value: number;
  plays: number;
  ms: number;
  topTrack: string;
}

export interface CalendarAnalytics {
  daysArray: Array<{ dateStr: string; plays: number; ms: number }>;
  longestStreak: number;
  busiestDay: { dateStr: string; plays: number; hours: number } | null;
  activeDaysCount: number;
  totalDaysCount: number;
  maxMs: number;
}

export interface DurationSpectrumAnalytics {
  chartData: Array<{ name: string; count: number; hours: number; color: string }>;
  avgDurationSec: number;
  shortestTrack: { name: string; artist: string; duration: string } | null;
  longestTrack: { name: string; artist: string; duration: string } | null;
}

export interface SessionsAnalytics {
  sessionCategories: Array<{ name: string; count: number; hours: number; color: string }>;
  totalSessions: number;
  avgSessionMins: number;
  longestMarathon: { duration: string; date: string; trackCount: number } | null;
}

export interface DiscoveryAnalytics {
  tracksTimeline: Array<{
    month: string;
    newPlays: number;
    repeatPlays: number;
    discoveryRate: number;
  }>;
  artistsTimeline: Array<{
    month: string;
    newPlays: number;
    repeatPlays: number;
    discoveryRate: number;
  }>;
  overallTrackDiscoveryPct: number;
  overallArtistDiscoveryPct: number;
  totalNewTracks: number;
  totalNewArtists: number;
}

export interface GoldenHourAnalytics {
  radarData: Array<{ hour: string; fullHour: number; plays: number; ms: number }>;
  goldenHourInfo: { hourLabel: string; plays: number; hours: number; pct: number } | null;
}

export interface BehaviorAnalytics {
  reasonData: Array<{ name: string; value: number; color: string }>;
  platformData: Array<{ name: string; value: number; color: string }>;
  completionRate: number;
}

export interface TopGenresAnalytics {
  genresList: GenreItem[];
  totalGenresMapped: number;
  dominantGenre: GenreItem | null;
  totalPlays: number;
  totalHours: number;
}

export interface VaultAnalyticsResult {
  velocity: VelocityPoint[];
  calendar: CalendarAnalytics;
  durationSpectrum: DurationSpectrumAnalytics;
  sessions: SessionsAnalytics;
  discovery: DiscoveryAnalytics;
  goldenHour: GoldenHourAnalytics;
  behavior: BehaviorAnalytics;
  topAlbums: AlbumSummary[];
  topGenres: TopGenresAnalytics;
}

/* ===== 9 Machine Learning Models ===== */
export type MLModelType =
  | 'personality'
  | 'anomaly'
  | 'obsession'
  | 'markov'
  | 'skip'
  | 'migration'
  | 'kmeans'
  | 'similarity'
  | 'drift';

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
  sampleArtists: Array<{ name: string; count: number; imageUrl?: string }>;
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
  hourlyDistribution: Array<{ hour: number; label: string; count: number }>;
  dayDistribution: Array<{ day: string; count: number }>;
}

export interface MarkovPrediction {
  track: string;
  artist: string;
  probability: number;
  count: number;
  confidence: 'High' | 'Medium' | 'Emerging';
  fineTunedScore: number;
  albumImageUrl?: string;
  spotifyUri?: string;
}

export interface MarkovRecommendation {
  seedTrack: string;
  seedAlbumImageUrl?: string;
  predictions: MarkovPrediction[];
  totalTransitionsFromSeed: number;
  tuningModel:
    | 'FIRST_ORDER_MARKOV_LAPLACE'
    | 'SESSION_COOCCURRENCE_FALLBACK'
    | 'HYBRID_BAYESIAN_FINE_TUNED'
    | 'COLD_START_BASE_PRIOR';
}

export interface MarkovModelSummary {
  totalUniqueTracks: number;
  totalTransitions: number;
  matrixDensity: number;
  topSequences: Array<{ sequence: string; count: number }>;
  tuningStatus: string;
}

export interface MarkovResult {
  summary: MarkovModelSummary;
  recommendation?: MarkovRecommendation;
  topTrackList: string[];
}

export interface SkipInsights {
  overallSkipRate: number;
  totalAnalyzed: number;
  personalizedThreshold: number;
  tuningModel:
    | 'EMPIRICAL_BAYES_BETA_BINOMIAL'
    | 'PERSONALIZED_Z_SCORE_FINE_TUNED'
    | 'GLOBAL_BASE_BASELINE';
  fatigueRecommendations: Array<{
    artist: string;
    riskLevel: 'HIGH' | 'MODERATE' | 'LOW';
    skipRate: number;
    advice: string;
    fineTunedScore: number;
    imageUrl?: string;
  }>;
  topSkippedArtists: Array<{
    artist: string;
    skipRate: number;
    totalPlays: number;
    skippedCount: number;
    imageUrl?: string;
  }>;
  topCompletedArtists: Array<{
    artist: string;
    completionRate: number;
    totalPlays: number;
    imageUrl?: string;
  }>;
  timeOfDayRisk: Array<{
    timeSlot: string;
    skipRate: number;
  }>;
}

export interface GalaxyNode {
  id: string;
  name: string;
  type: 'artist' | 'era';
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

export interface TrackLifecycle {
  trackName: string;
  artistName: string;
  uri?: string;
  totalPlays: number;
  totalHours: number;
  firstPlayed: string;
  lastPlayed: string;
  peakMonth: string;
  peakMonthPlays: number;
  halfLifeDays: number;
  decayRate: number;
  status: 'SURGING' | 'PEAK' | 'DECAYING' | 'DORMANT_LEGEND' | 'EVERGREEN';
  monthlyTimeline: Array<{ month: string; plays: number }>;
}

export interface Artifact {
  trackName: string;
  artistName: string;
  albumName?: string;
  albumImageUrl?: string;
  peakPeriod: string;
  peakPlays: number;
  recentPlays: number;
  dropoffPct: number;
  totalPlays: number;
  totalHours: number;
  uri: string;
  status: 'BURIED_TREASURE' | 'COLD_TURKEY' | 'SUDDEN_DROP' | 'FADED_ANTHEM';
}

export interface EraMigrationNode {
  year: string;
  topArtists: Array<{ name: string; share: number; plays: number }>;
  soundDominance: string;
  diversityIndex: number;
}

export interface ArchetypeDimension {
  name: string;
  leftLabel: string;
  rightLabel: string;
  score: number;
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
    loyaltyRate: number;
    nocturnalRatio: number;
    skipTolerance: number;
    sessionEnduranceMins: number;
  };
}

export interface CapsuleTrack {
  name: string;
  artist: string;
  album?: string;
  imageUrl?: string;
  plays: number;
  uri?: string;
}

export interface SoundCapsule {
  periodLabel: string;
  eraDescription: string;
  vibeTheme: string;
  totalStreams: number;
  totalHours: number;
  topArtists: string[];
  capsuleTracks: CapsuleTrack[];
}

export interface SimilarityNode {
  id: string;
  name: string;
  plays: number;
  hours: number;
  clusterId: number;
  degree: number;
  topNeighbor?: string;
  topScore: number;
}

export interface SimilarityEdge {
  source: string;
  target: string;
  similarity: number;
  coOccurrences: number;
  ppmi: number;
}

export interface SimilarityCommunity {
  id: number;
  label: string;
  anchorArtist: string;
  artists: string[];
  cohesionScore: number;
}

export interface ArtistSimilarityResult {
  nodes: SimilarityNode[];
  edges: SimilarityEdge[];
  communities: SimilarityCommunity[];
  totalSessionsAnalyzed: number;
  totalArtistsEvaluated: number;
  algorithm: string;
}

export interface DriftArtistShift {
  name: string;
  prevShare: number;
  currShare: number;
  delta: number;
}

export interface DriftPeriodPoint {
  period: string;
  plays: number;
  driftScore: number;
  entropyScore: number;
  topArtist: string;
  isPivot: boolean;
}

export interface TastePivotPoint {
  period: string;
  previousPeriod: string;
  driftScore: number;
  zScore: number;
  exitingArtists: DriftArtistShift[];
  risingArtists: DriftArtistShift[];
  summary: string;
}

export interface TasteDriftResult {
  periods: DriftPeriodPoint[];
  pivots: TastePivotPoint[];
  averageDrift: number;
  stabilityScore: number;
  mostVolatilePeriod?: string;
  algorithm: string;
}
