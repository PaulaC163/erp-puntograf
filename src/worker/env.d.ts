export interface Env {
  DB: D1Database;
  R2_BUCKET: R2Bucket;
  OPENAI_API_KEY?: string;
}

declare global {
  interface Env {
    DB: D1Database;
    R2_BUCKET: R2Bucket;
    OPENAI_API_KEY?: string;
  }
}