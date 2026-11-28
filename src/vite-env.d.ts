/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APPLE_PREMIUM_PRODUCT_ID?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_ACCOUNT_SERVICES_ENABLED?: string;
  readonly VITE_SUPPORT_EMAIL?: string;
  readonly VITE_PRIVACY_URL?: string;
  readonly VITE_TERMS_URL?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_STRIPE_PAYMENT_LINK_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
