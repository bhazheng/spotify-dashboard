import NextAuth, { customFetch } from "next-auth";
import Spotify from "next-auth/providers/spotify";

const spotifyTokenProxy: typeof fetch = async (input, init) => {
  if (init?.body) {
    if (init.body instanceof URLSearchParams) {
      const redirectUri = init.body.get("redirect_uri");
      if (redirectUri && redirectUri.includes("localhost:3000")) {
        init.body.set("redirect_uri", redirectUri.replace("localhost:3000", "127.0.0.1:3000"));
      }
    } else if (typeof init.body === "string" && init.body.includes("localhost:3000")) {
      init.body = init.body.replace(/localhost:3000/g, "127.0.0.1:3000");
    }
  }
  return fetch(input, init);
};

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
      signal: AbortSignal.timeout(6000),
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

// Strictly enforce 1-day (24 hours / 86400 seconds) session expiration
const SESSION_MAX_AGE_SEC = 24 * 60 * 60;
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SEC * 1000;

export const authConfig = {
  secret,
  trustHost: true,
  basePath: "/api/auth",
  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === "production" ? "__Secure-authjs.session-token" : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    callbackUrl: {
      name: process.env.NODE_ENV === "production" ? "__Secure-authjs.callback-url" : "authjs.callback-url",
      options: {
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name: process.env.NODE_ENV === "production" ? "__Host-authjs.csrf-token" : "authjs.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    state: {
      name: process.env.NODE_ENV === "production" ? "__Secure-authjs.state" : "authjs.state",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 900,
      },
    },
    pkceCodeVerifier: {
      name: process.env.NODE_ENV === "production" ? "__Secure-authjs.pkce.code_verifier" : "authjs.pkce.code_verifier",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 900,
      },
    },
  },
  providers: [
    Spotify({
      clientId: clientId || process.env.SPOTIFY_CLIENT_ID || process.env.AUTH_SPOTIFY_ID || "",
      clientSecret: clientSecret || process.env.SPOTIFY_CLIENT_SECRET || process.env.AUTH_SPOTIFY_SECRET || "",
      authorization: {
        url: "https://accounts.spotify.com/authorize",
        params: {
          scope: scopes,
          show_dialog: "true",
        },
      },
      client: {
        token_endpoint_auth_method: "client_secret_post",
      },
      [customFetch]: spotifyTokenProxy,
    }),
  ],
  callbacks: {
    async redirect({ url, baseUrl }: { url: string; baseUrl: string }) {
      const canonicalBase = baseUrl.replace("localhost", "127.0.0.1");
      if (url.startsWith("/")) return `${canonicalBase}${url}`;
      try {
        const parsed = new URL(url);
        if (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") {
          parsed.hostname = "127.0.0.1";
          return parsed.toString();
        }
      } catch {}
      return canonicalBase;
    },

    async jwt({ token, account, user }: any) {
      const now = Date.now();
      // Initial Sign In: Record exact creation timestamp & 1-day hard expiration
      if (account && user) {
        const canonicalId = account.providerAccountId || user.id || user.email;
        const normalizedUser = {
          ...user,
          id: canonicalId,
        };
        return {
          ...token,
          createdAt: now,
          sessionExpiresAt: now + SESSION_MAX_AGE_MS,
          accessToken: account.access_token,
          accessTokenExpires: account.expires_at
            ? account.expires_at * 1000
            : now + 3600 * 1000,
          refreshToken: account.refresh_token,
          user: normalizedUser,
        };
      }

      // Hard 1-Day Session Expiration Check (Past 24 hours = Expired)
      if (token.sessionExpiresAt && now > (token.sessionExpiresAt as number)) {
        console.warn("[NextAuth] 1-day session expired. Invalidation triggered.");
        return {
          ...token,
          error: "SessionExpiredError",
          accessToken: undefined,
        };
      }

      // If Spotify access token is still fresh, return active token
      if (token.accessTokenExpires && now < (token.accessTokenExpires as number)) {
        return token;
      }

      // Refresh Spotify Access Token within the 1-day window
      return refreshAccessToken(token);
    },
    async session({ session, token }: any) {
      if (token.error === "SessionExpiredError") {
        session.error = "SessionExpiredError";
        session.accessToken = undefined;
        return session;
      }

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
  session: {
    strategy: "jwt" as const,
    maxAge: SESSION_MAX_AGE_SEC, // 1 day = 86400 seconds
  },
  jwt: {
    maxAge: SESSION_MAX_AGE_SEC, // 1 day = 86400 seconds
  },
  pages: {
    signIn: "/",
    error: "/",
  },
};

export const { handlers, signIn, signOut, auth } = NextAuth(authConfig);
