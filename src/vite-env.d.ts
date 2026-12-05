/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_STRIPE_PAYMENT_LINK_URL?: string;
  /** Off unless the string "true". Gates account-actions deletion. */
  readonly VITE_ACCOUNT_SERVICES_ENABLED?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
