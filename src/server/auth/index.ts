import NextAuth from "next-auth";
import Spotify from "next-auth/providers/spotify";

const scopes = [
  "user-read-email",
  "user-read-private",
  "user-top-read",
  "user-read-recently-played",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  "user-library-read",
  "user-follow-read",
  "user-read-playback-position",
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-public",
  "playlist-modify-private",
].join(" ");

const clientId =
  process.env.SPOTIFY_CLIENT_ID ||
  process.env.AUTH_SPOTIFY_ID ||
  process.env.SPOTIFY_ID ||
  "";

const clientSecret =
  process.env.SPOTIFY_CLIENT_SECRET ||
  process.env.AUTH_SPOTIFY_SECRET ||
  process.env.SPOTIFY_SECRET ||
  "";

const secret =
  process.env.AUTH_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  "spotify-vault-jwt-encryption-secret-key-32chars-secure";

async function refreshAccessToken(token: any) {
  try {
    const activeClientId = clientId || process.env.SPOTIFY_CLIENT_ID || process.env.AUTH_SPOTIFY_ID;
    const activeClientSecret = clientSecret || process.env.SPOTIFY_CLIENT_SECRET || process.env.AUTH_SPOTIFY_SECRET;

    if (!token.refreshToken || !activeClientId || !activeClientSecret) {
      throw new Error("No refresh token or credentials available");
    }

    const basicAuth = Buffer.from(`${activeClientId}:${activeClientSecret}`).toString("base64");

    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: token.refreshToken,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw data;
    }

    return {
      ...token,
      accessToken: data.access_token,
      accessTokenExpires: Date.now() + (data.expires_in ?? 3600) * 1000,
      refreshToken: data.refresh_token ?? token.refreshToken,
    };
  } catch (error) {
    console.error("[NextAuth] Error refreshing access token", error);
    return {
      ...token,
      error: "RefreshAccessTokenError",
    };
  }
}

export const authConfig = {
  secret,
  trustHost: false,
  basePath: "/api/auth",
  providers: [
    Spotify({
      clientId: clientId || process.env.SPOTIFY_CLIENT_ID || process.env.AUTH_SPOTIFY_ID || "",
      clientSecret: clientSecret || process.env.SPOTIFY_CLIENT_SECRET || process.env.AUTH_SPOTIFY_SECRET || "",
      authorization: {
        url: "https://accounts.spotify.com/authorize",
        params: {
          scope: scopes,
          show_dialog: "true",
          redirect_uri: process.env.NODE_ENV === "production" 
            ? "https://spotify-dashboard.bhazheng.workers.dev/api/auth/callback/spotify"
            : "http://127.0.0.1:3000/api/auth/callback/spotify",
        },
      },
      client: {
        token_endpoint_auth_method: "client_secret_post",
      },
    }),
  ],
  callbacks: {
    async redirect({ url, baseUrl }: { url: string; baseUrl: string }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        const parsed = new URL(url);
        if (parsed.origin === baseUrl || parsed.hostname === "127.0.0.1") {
          return url;
        }
      } catch {}
      return baseUrl;
    },
    async jwt({ token, account, user }: any) {
      if (account && user) {
        return {
          ...token,
          accessToken: account.access_token,
          accessTokenExpires: account.expires_at
            ? account.expires_at * 1000
            : Date.now() + 3600 * 1000,
          refreshToken: account.refresh_token,
          user,
        };
      }

      if (token.accessTokenExpires && Date.now() < (token.accessTokenExpires as number)) {
        return token;
      }

      return refreshAccessToken(token);
    },
    async session({ session, token }: any) {
      session.accessToken = token.accessToken as string;
      session.error = token.error as string | undefined;
      if (token.user) {
        session.user = {
          ...session.user,
          ...(token.user as any),
        };
      }
      return session;
    },
  },
  pages: {
    signIn: "/",
    error: "/",
  },
};

export const { handlers, signIn, signOut, auth } = NextAuth(authConfig);
