export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  AUTH_SECRET?: string;
  D1_REST_SECRET?: string;
}

export type HonoEnv = {
  Bindings: Env;
  Variables: {
    userId: string;
  };
};
