export interface Env {
  DB?: any;
  BUCKET?: any;
  AUTH_SECRET?: string;
  D1_REST_SECRET?: string;
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
  NEXTAUTH_URL?: string;
}

export type HonoEnv = {
  Bindings: Env;
  Variables: {
    userId: string;
    accessToken?: string;
    session?: any;
  };
};
