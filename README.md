<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Focus Advantage

Vite + React + TypeScript focus MVP, wrapped with Capacitor for **iOS and Android**. The web build is the codebase that ships on phones. Live web (reference / magic-link host): https://focus-advantage.vercel.app

The shipped path is **Onboarding → Auth → Dashboard / Focus Timer → Paywall**. Guest mode stays local. Signed-in users persist mission, review, onboarding, streak, and completed sessions in Supabase.

App ID: `app.focusadvantage` (reverse of `focusadvantage.app`). Custom URL scheme: `focusadvantage://`.

## Run locally

**Prerequisites:** Node.js

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and fill in values
3. Run the app: `npm run dev`

`npm run lint` typechecks the live MVP path.

| Script | What it does |
| --- | --- |
| `npm run build` | Vite production build → `dist/` |
| `npm run cap:sync` | Build web assets, then `npx cap sync` into native projects |
| `npm run cap:android` | Sync, then open the Android project in Android Studio |
| `npm run cap:ios` | Sync, then open the iOS project in Xcode (Mac only) |

## Environment variables

Required for magic-link sign-in and cloud save (also set these on Vercel):

- `VITE_SUPABASE_URL` — `https://zsswidmafowdlwymuide.supabase.co`
- `VITE_SUPABASE_ANON_KEY` — project anon/public key

Optional:

- `VITE_APP_URL` — magic-link redirect override on **web** (defaults to `window.location.origin`). Native builds always use `focusadvantage://auth/callback`.
- `VITE_STRIPE_PAYMENT_LINK_URL` — paywall checkout link (USD, $9.99 / month; hardcoded fallback is the USD Premium Payment Link)
- `GEMINI_API_KEY` / `APP_URL` — kept for compatibility; unused by the current MVP path

Without the Supabase vars, the **signed-in** path shows a configure-Supabase message. **Continue as Guest** still works on-device.

## Enable magic-link auth

1. In Supabase → **Authentication → URL Configuration**:
   - Site URL: `https://focus-advantage.vercel.app`
   - Redirect URLs:
     - `https://focus-advantage.vercel.app`
     - `https://focus-advantage.vercel.app/**`
     - `http://localhost:3000`
     - `http://localhost:3000/**`
     - `focusadvantage://`
     - `focusadvantage://auth/callback`
     - `focusadvantage://**`
2. Keep the Email provider enabled and allow magic links.
3. Run the SQL in `supabase/migrations/` in order in the SQL editor (or `supabase db push`). Do not drop existing billing tables (`billing_statuses`, `customers`, `subscriptions`, `newsletter_signups`).
4. In Vercel → Project → Settings → Environment Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Production (and Preview if you test there).
5. Redeploy. Send yourself a magic link and confirm the callback returns to the app with a session.

On a phone, the magic link should return via `focusadvantage://auth/callback`. The Capacitor App plugin listens for that URL and exchanges the PKCE `code` (or hash tokens) for a Supabase session. Keep the app installed and recently used so the PKCE verifier is still in WebView storage.

## Native iOS / Android (Capacitor)

The iOS and Android projects bundle the same Vite build. The app hides Premium purchase prompts and disables Stripe checkout on native; Stripe checkout remains available on web. Apple IAP and Google Play Billing are not implemented. Verify these boundaries on devices before distribution.

### Prerequisites

- Node.js 22+
- Same `.env.local` (or CI env) as web — `VITE_*` values are baked in at `npm run build`
- **Android:** Android Studio Otter (2025.2.1) or newer, Android SDK 36 and a Java 21 toolchain
- **iOS:** a Mac with Xcode 26+ and the iOS SDK. The committed project uses Swift Package Manager, so CocoaPods is not required.

Do **not** set `server.url` to localhost in `capacitor.config.ts` for a release build. That file is configured for local assets (`webDir: dist`, Android HTTPS, default Capacitor scheme on iOS and no live-reload URL).

### Android (in this repo)

The `android/` project is committed and can be opened in Android Studio.

```bash
npm install
# Bake Supabase keys into the web bundle
npm run cap:sync
npm run cap:android
# or: npx cap open android
```

In Android Studio: wait for Gradle sync, pick an emulator or device, then Run. The `focusadvantage://` scheme is registered in `AndroidManifest.xml` / `strings.xml` (`custom_url_scheme`).

### iOS (project is in-repo; Xcode still needs a Mac)

The `ios/` Xcode project is committed (Capacitor 8 + Swift Package Manager). Generating it did **not** require a Mac. **Building, signing, Archive, and TestFlight still do** — Xcode is macOS-only.

Store-ready plist/branding and the Owner TestFlight runbook: **[docs/IOS_TESTFLIGHT.md](docs/IOS_TESTFLIGHT.md)**.

- Display name: Focus Advantage. Bundle id: `app.focusadvantage`.
- Custom URL scheme `focusadvantage://` (auth return: `focusadvantage://auth/callback`) is in `ios/App/App/Info.plist`.
- Open **`ios/App/App.xcodeproj`** (SPM, not CocoaPods). There is no `App.xcworkspace` to open.
- Native purchase prompts and Stripe checkout are disabled; native store billing is not implemented.

On a Mac with Xcode 26+:

```bash
npm install
npm run cap:sync
npm run cap:ios
# or: npx cap open ios
```

In Xcode: set your Apple Developer team under **Signing & Capabilities**, pick a simulator or device, then Run. Follow [docs/IOS_TESTFLIGHT.md](docs/IOS_TESTFLIGHT.md) for Archive → App Store Connect → TestFlight internal testing.

## Stripe web billing (Premium)

Web Premium is a Stripe Payment Link ($9.99 USD / month) on the Quotemate Stripe account. Success redirect: `https://focusadvantage.io/?billing=success`. The app polls `billing-status` after that return so Premium sticks once the webhook has written `billing_statuses`.

Signed-in checkout prefills the magic-link email. Guest checkout can still pay; Premium unlocks when that person signs in with the **same email Stripe charged**.

### Edge Functions

| Function | JWT | Role |
| --- | --- | --- |
| `stripe-webhook` | `verify_jwt=false` | Stripe signature required |
| `billing-status` | `verify_jwt=false` | Reads `billing_statuses` by email (JWT email wins when present) |

Webhook URL (exact):

`https://zsswidmafowdlwymuide.supabase.co/functions/v1/stripe-webhook`

### Secrets (Supabase Edge Functions — not `VITE_*`)

```bash
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_... STRIPE_SECRET_KEY=sk_...
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically. `STRIPE_SECRET_KEY` (or `STRIPE_API_KEY`) is used to look up customer email when a webhook payload does not include it.

### Deploy

```bash
supabase db push
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy billing-status --no-verify-jwt
```

Or paste `supabase/migrations/20260909021700_billing_rls_and_indexes.sql` in the SQL editor, then deploy the two functions from the Dashboard with **Verify JWT** turned **off**.

### Stripe Dashboard webhook

This repo does **not** register the endpoint. After deploy, in Stripe → Developers → Webhooks (Quotemate / `acct` used by Payment Link `plink_1UCrhwIntRZlTVTNWoWvMfzy`):

1. Add endpoint URL `https://zsswidmafowdlwymuide.supabase.co/functions/v1/stripe-webhook`
2. Events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
3. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`

Price: `price_1UCrhmIntRZlTVTNuw3xjOEl`.

### Known blockers (later tickets)

- **Store billing is not implemented.** The native app hides Premium purchase prompts and cannot open Stripe checkout through its upgrade flow. Verify this in device testing. To sell Premium inside the app, implement compliant store billing or an applicable storefront-specific alternative before enabling purchase prompts. See [docs/IOS_TESTFLIGHT.md](docs/IOS_TESTFLIGHT.md).
- Universal Links / App Links for `https://focus-advantage.vercel.app` are not configured yet. Custom-scheme return (`focusadvantage://`) is the auth path for devices.
- Live-reload (`server.url` + `cleartext`) is a local-only Capacitor tweak. Never ship it.
