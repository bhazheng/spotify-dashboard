export interface MockUserProfile {
  id: string;
  display_name: string;
  email: string;
  followers: { total: number };
  product: string;
  images: { url: string }[];
  external_urls: { spotify: string };
  country: string;
}

export const MOCK_USER: MockUserProfile = {
  id: "studio_listener",
  display_name: "Retro Vinyl",
  email: "listener@spotify-analytics.dev",
  followers: { total: 1420 },
  product: "premium",
  images: [
    {
      url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80",
    },
  ],
  external_urls: { spotify: "https://open.spotify.com" },
  country: "US",
};

export const MOCK_ARTISTS = [
  {
    id: "1",
    name: "Radiohead",
    genres: ["art rock", "alternative rock", "melancholia"],
    popularity: 88,
    images: [
      {
        url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop&q=80",
      },
    ],
    followers: { total: 8500000 },
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "2",
    name: "Daft Punk",
    genres: ["electro", "french house", "synthpop"],
    popularity: 91,
    images: [
      {
        url: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=80",
      },
    ],
    followers: { total: 10200000 },
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "3",
    name: "Tame Impala",
    genres: ["psychedelic pop", "indie rock", "neo-psychedelia"],
    popularity: 86,
    images: [
      {
        url: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&auto=format&fit=crop&q=80",
      },
    ],
    followers: { total: 7200000 },
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "4",
    name: "Pink Floyd",
    genres: ["progressive rock", "psychedelic rock", "classic rock"],
    popularity: 84,
    images: [
      {
        url: "https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=300&auto=format&fit=crop&q=80",
      },
    ],
    followers: { total: 19500000 },
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "5",
    name: "Kendrick Lamar",
    genres: ["conscious hip hop", "west coast rap"],
    popularity: 94,
    images: [
      {
        url: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=300&auto=format&fit=crop&q=80",
      },
    ],
    followers: { total: 24000000 },
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "6",
    name: "Khruangbin",
    genres: ["psychedelic soul", "funk rock", "chillhop"],
    popularity: 76,
    images: [
      {
        url: "https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=300&auto=format&fit=crop&q=80",
      },
    ],
    followers: { total: 1800000 },
    external_urls: { spotify: "https://open.spotify.com" },
  },
];

export const MOCK_TRACKS = [
  {
    id: "t1",
    name: "Paranoid Android",
    artists: [{ name: "Radiohead" }],
    album: {
      id: "a1",
      name: "OK Computer",
      release_date: "1997-05-21",
      artists: [{ name: "Radiohead" }],
      images: [
        {
          url: "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300&auto=format&fit=crop&q=80",
        },
      ],
      external_urls: { spotify: "https://open.spotify.com" },
    },
    duration_ms: 387000,
    popularity: 82,
    preview_url: "https://cdn.freesound.org/previews/612/612642_11861866-lq.mp3",
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "t2",
    name: "Instant Crush (feat. Julian Casablancas)",
    artists: [{ name: "Daft Punk" }, { name: "Julian Casablancas" }],
    album: {
      id: "a2",
      name: "Random Access Memories",
      release_date: "2013-05-17",
      artists: [{ name: "Daft Punk" }],
      images: [
        {
          url: "https://images.unsplash.com/photo-1461360370896-922624d12aa1?w=300&auto=format&fit=crop&q=80",
        },
      ],
      external_urls: { spotify: "https://open.spotify.com" },
    },
    duration_ms: 337000,
    popularity: 85,
    preview_url: "https://cdn.freesound.org/previews/612/612642_11861866-lq.mp3",
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "t3",
    name: "The Less I Know The Better",
    artists: [{ name: "Tame Impala" }],
    album: {
      id: "a3",
      name: "Currents",
      release_date: "2015-07-17",
      artists: [{ name: "Tame Impala" }],
      images: [
        {
          url: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=300&auto=format&fit=crop&q=80",
        },
      ],
      external_urls: { spotify: "https://open.spotify.com" },
    },
    duration_ms: 216000,
    popularity: 89,
    preview_url: "https://cdn.freesound.org/previews/612/612642_11861866-lq.mp3",
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "t4",
    name: "Time",
    artists: [{ name: "Pink Floyd" }],
    album: {
      id: "a4",
      name: "The Dark Side of the Moon",
      release_date: "1973-03-01",
      artists: [{ name: "Pink Floyd" }],
      images: [
        {
          url: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=80",
        },
      ],
      external_urls: { spotify: "https://open.spotify.com" },
    },
    duration_ms: 425000,
    popularity: 79,
    preview_url: "https://cdn.freesound.org/previews/612/612642_11861866-lq.mp3",
    external_urls: { spotify: "https://open.spotify.com" },
  },
  {
    id: "t5",
    name: "Texas Sun",
    artists: [{ name: "Khruangbin" }, { name: "Leon Bridges" }],
    album: {
      id: "a5",
      name: "Texas Sun",
      release_date: "2020-02-07",
      artists: [{ name: "Khruangbin" }],
      images: [
        {
          url: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=300&auto=format&fit=crop&q=80",
        },
      ],
      external_urls: { spotify: "https://open.spotify.com" },
    },
    duration_ms: 252000,
    popularity: 81,
    preview_url: "https://cdn.freesound.org/previews/612/612642_11861866-lq.mp3",
    external_urls: { spotify: "https://open.spotify.com" },
  },
];

export const MOCK_AUDIO_FEATURES = {
  danceability: 0.68,
  energy: 0.74,
  valence: 0.58,
  acousticness: 0.32,
  instrumentalness: 0.44,
  tempo: 122.4,
  topFeaturesSummary: {
    mostEnergetic: "Instant Crush",
    happiest: "Texas Sun",
    avgBpm: 122,
    mood: "Chill & Analytical",
  },
};

export const MOCK_RECENTLY_PLAYED = [
  {
    track: MOCK_TRACKS[0],
    played_at: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
  },
  {
    track: MOCK_TRACKS[1],
    played_at: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    track: MOCK_TRACKS[2],
    played_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    track: MOCK_TRACKS[3],
    played_at: new Date(Date.now() - 1000 * 60 * 250).toISOString(),
  },
  {
    track: MOCK_TRACKS[4],
    played_at: new Date(Date.now() - 1000 * 60 * 400).toISOString(),
  },
];

export const MOCK_PLAYLISTS = [
  {
    id: "p1",
    name: "Late Night Vinyl Sessions",
    tracks: { total: 48 },
    images: [
      {
        url: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=300&auto=format&fit=crop&q=80",
      },
    ],
    owner: { display_name: "Spotify Curator" },
    external_urls: { spotify: "https://open.spotify.com" },
    public: true,
  },
  {
    id: "p2",
    name: "Late Night Studio Focus",
    tracks: { total: 112 },
    images: [
      {
        url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop&q=80",
      },
    ],
    owner: { display_name: "Spotify Curator" },
    external_urls: { spotify: "https://open.spotify.com" },
    public: false,
  },
  {
    id: "p3",
    name: "Psych Rock & Groove",
    tracks: { total: 64 },
    images: [
      {
        url: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&auto=format&fit=crop&q=80",
      },
    ],
    owner: { display_name: "Spotify Curator" },
    external_urls: { spotify: "https://open.spotify.com" },
    public: true,
  },
];
