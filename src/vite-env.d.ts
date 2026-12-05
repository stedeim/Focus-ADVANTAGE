/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_STRIPE_PAYMENT_LINK_URL?: string;
  readonly VITE_LEGAL_LAST_UPDATED: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
