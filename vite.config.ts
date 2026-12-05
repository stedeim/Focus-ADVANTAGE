import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function legalLastUpdatedDate(env: Record<string, string>): string {
  const override = (process.env.VITE_LEGAL_LAST_UPDATED || env.VITE_LEGAL_LAST_UPDATED || '').trim();
  if (override && override !== '[LAST UPDATED: set at deploy]') {
    return override;
  }
  // Vercel sets VERCEL_ENV=production on production builds. Fail those builds
  // if the date is not pinned, so a later rebuild cannot silently change
  // "Last updated". Set VITE_LEGAL_LAST_UPDATED in the Vercel project
  // Production environment to a "D Month YYYY" string (example: "5 December 2026")
  // before deploying.
  const vercelEnv = process.env.VERCEL_ENV || env.VERCEL_ENV;
  if (vercelEnv === 'production') {
    throw new Error(
      'VITE_LEGAL_LAST_UPDATED must be set for a Vercel production build to a "D Month YYYY" date (example: "5 December 2026").',
    );
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Edmonton',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const legalLastUpdated = legalLastUpdatedDate(env);
  // Vite exposes VITE_* on import.meta.env; define also inlines the string.
  process.env.VITE_LEGAL_LAST_UPDATED = legalLastUpdated;
  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'import.meta.env.VITE_LEGAL_LAST_UPDATED': JSON.stringify(legalLastUpdated),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
