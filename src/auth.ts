import NextAuth, { customFetch } from "next-auth";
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
].join(" ");

const clientId = process.env.SPOTIFY_CLIENT_ID || process.env.AUTH_SPOTIFY_ID;
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || process.env.AUTH_SPOTIFY_SECRET;

async function refreshAccessToken(token: any) {
  try {
    if (!token.refreshToken) {
      throw new Error("No refresh token available");
    }

    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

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
    console.error("Error refreshing access token", error);
    return {
      ...token,
      error: "RefreshAccessTokenError",
    };
  }
}

export const authConfig = {
  trustHost: true,
  basePath: "/api/auth",
  providers: [
    Spotify({
      clientId,
      clientSecret,
      authorization: `https://accounts.spotify.com/authorize?scope=${encodeURIComponent(scopes)}`,
      checks: ["none"],
      [customFetch]: async (input: any, init: any) => {
        const options = init ? { ...init } : {};
        if (options.body) {
          if (typeof options.body === "string") {
            options.body = options.body
              .replace(/localhost%3A3000/g, "127.0.0.1%3A3000")
              .replace(/localhost:3000/g, "127.0.0.1:3000");
          } else if (options.body instanceof URLSearchParams) {
            options.body = options.body
              .toString()
              .replace(/localhost%3A3000/g, "127.0.0.1%3A3000")
              .replace(/localhost:3000/g, "127.0.0.1:3000");
          }
        }
        return fetch(input, options);
      },
    } as any),
  ],
  callbacks: {
    async jwt({ token, account, user }: any) {
      // Initial sign-in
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

      // Return previous token if the access token has not expired yet
      if (token.accessTokenExpires && Date.now() < (token.accessTokenExpires as number)) {
        return token;
      }

      // Access token has expired, try to refresh it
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
  },
};

export const { handlers, signIn, signOut, auth } = NextAuth(authConfig);



