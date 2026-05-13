/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  /** ISO 8601 例: 2026-06-01T00:00:00+09:00 */
  readonly VITE_RELEASE_AT: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
