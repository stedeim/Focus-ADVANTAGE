<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Focus Advantage

Vite + React + TypeScript focus MVP, wrapped with Capacitor for **iOS and Android**. The web build is the codebase that ships on phones. Public site: https://focusadvantage.io (Vercel host: https://focus-advantage.vercel.app).

The shipped path is **Onboarding → Auth → Dashboard / Focus Timer → Paywall**. Guest mode stays local. Signed-in users persist mission, review, onboarding, streak, and completed sessions in Supabase.

In-app legal routes (no login required): `/privacy`, `/terms`, `/support`, `/delete-account`. Support: stedeim@gmail.com.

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
   - Site URL: `https://focusadvantage.io` (or the Vercel host if the custom domain is not yet attached)
   - Redirect URLs:
     - `https://focusadvantage.io`
     - `https://focusadvantage.io/**`
     - `https://focus-advantage.vercel.app`
     - `https://focus-advantage.vercel.app/**`
     - `http://localhost:3000`
     - `http://localhost:3000/**`
     - `focusadvantage://`
     - `focusadvantage://auth/callback`
     - `focusadvantage://**`
2. Keep the Email provider enabled and allow magic links.
3. Run the SQL in `supabase/migrations/` in order in the SQL editor (or `supabase db push`). Do not drop existing billing tables (`billing_statuses`, `customers`, `subscriptions`, `newsletter_signups`). That set includes:
   - `supabase/migrations/20260906152400_profiles_and_focus_sessions.sql`
   - `supabase/migrations/20260909020000_account_deletion.sql`
   - `supabase/migrations/20260909021700_billing_rls_and_indexes.sql`
4. Deploy the account-deletion function (uses the project's built-in `SUPABASE_SERVICE_ROLE_KEY`; no extra secret):
   - `supabase functions deploy delete-account`

   Stripe webhook and `billing-status` deploy steps are under **Stripe web billing** below.
5. In Vercel → Project → Settings → Environment Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Production (and Preview if you test there).
6. Redeploy. Send yourself a magic link and confirm the callback returns to the app with a session.

On a phone, the magic link should return via `focusadvantage://auth/callback`. The Capacitor App plugin listens for that URL and exchanges the PKCE `code` (or hash tokens) for a Supabase session. Keep the app installed and recently used so the PKCE verifier is still in WebView storage.

## Native iOS / Android (Capacitor)

Primary product targets are the phone apps. Stripe checkout stays on the **web paywall only** for now. Apple IAP and Google Play Billing are a later ticket.

### Prerequisites

- Node.js 20+
- Same `.env.local` (or CI env) as web — `VITE_*` values are baked in at `npm run build`
- **Android:** Android Studio (Ladybug / recent) + Android SDK
- **iOS:** a Mac with Xcode 16+ and CocoaPods. This Linux/CI environment cannot generate a complete `ios/` project.

Do **not** set `server.url` to localhost in `capacitor.config.ts` for a release build. That file is production-safe (`webDir: dist`, HTTPS schemes, no live-reload URL).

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
- **Apple IAP is required before a public App Store Premium.** Stripe is web-only.

On a Mac with Xcode 16+:

```bash
npm install
npm run cap:sync
npm run cap:ios
# or: npx cap open ios
```

In Xcode: set your Apple Developer team under **Signing & Capabilities**, pick a simulator or device, then Run. Follow [docs/IOS_TESTFLIGHT.md](docs/IOS_TESTFLIGHT.md) for Archive → App Store Connect → TestFlight internal testing.

## Stripe web billing (Premium)

Web Premium is a Stripe Payment Link ($9.99 USD / month) on the Focus Advantage Stripe account. Success redirect: `https://focusadvantage.io/?billing=success`. The app polls `billing-status` after that return so Premium sticks once the webhook has written `billing_statuses`.

`STRIPE_SECRET_KEY` and the webhook signing secret must come from the Focus Advantage Stripe account. Set `FA_STRIPE_PRICE_IDS` and `FA_STRIPE_PRODUCT_IDS` to that account's price and product ids. If both are empty, account deletion fails closed and does not cancel or purge.

### account-actions response codes

`account-actions` is off unless `ACCOUNT_ACTIONS_ENABLED` is the string `true`. A written `fa_account_deleted` tag counts as a billing change. If a cancel fails after that tag is written, the function clears the tag. A response that shows the tag is gone, with no cancelled subscription, is `failed_no_change`. A failed clear, or a clear whose response was lost, is `cancelled_not_deleted`. A table counts as touched when a delete statement runs without error, including a delete of zero rows. A missing table or column does not count. A transient auth error on `preferences` or `save_preferences` uses the generic account-action error. It does not say "Nothing was removed."

Checkout and `customer.subscription.created` compare `created` with `fa_account_deleted_at` in whole seconds. `created >= floor(fa_account_deleted_at)` is a new purchase, including a rebuy in the same second, because Stripe stores `created` as unix seconds. `invoice.paid`, `subscription.updated`, and `subscription.deleted` are still skipped when the subscription's created second is at or before that floored time. A tag with a missing or unparseable `fa_account_deleted_at` skips the write. If the customer is tagged and `created` cannot be resolved, the webhook returns 500 and writes nothing so Stripe retries, unless the subscription GET is a 404. A failed customer GET is the same 500 retry. A tagged `invoice.paid` or `invoice.payment_failed` with no subscription id — not on `object.subscription` and not on `parent.subscription_details.subscription` — skips with 200. The log line is the event type only.

| HTTP | Code | Meaning |
| --- | --- | --- |
| 200 | | Account deleted. Body is `{ "deleted": true }`. |
| 204 | | CORS preflight. |
| 400 | | Bad request. A caller-supplied user id or email, or an unknown action. |
| 401 | `unauthorized` | Missing or invalid bearer token. |
| 401 | `email_unconfirmed` | The token's user exists, but `email_confirmed_at` is missing. |
| 401 | `account_not_found` | The token's user no longer exists. |
| 401 | `reauth_required` | Delete needs a sign-in within the last 10 minutes. |
| 403 | `contact_support` | Billing identity does not match, or a subscription cannot be classified or mixes Focus Advantage and other items. Nothing was changed. |
| 404 | | `ACCOUNT_ACTIONS_ENABLED` is not `true`. No auth or Stripe work. |
| 405 | | Method other than POST. |
| 409 | `subscription_confirmation_required` | An ongoing Focus Advantage subscription needs `confirm_cancel_subscription: true`. Nothing was changed. |
| 500 | `failed_no_change` | Delete only. No tag remains, no subscription was cancelled, and no delete statement ran. This includes a cancel whose deletion tag was confirmed cleared, and a transient auth lookup before any delete step. |
| 502 | `failed_no_change` | Same outcome when the failure was a Stripe error. |
| 500 | | `preferences` or `save_preferences` failed, including a transient auth lookup. The message is the generic account-action error. |
| 500 | `partial_purge` | No billing change, but at least one table delete ran, then a later step failed. |
| 500 | `cancelled_not_deleted` | A deletion tag is still saved, a clear response was lost, or a subscription was cancelled, and a later step failed. |
| 503 | `not_configured` | `FA_STRIPE_PRICE_IDS` and `FA_STRIPE_PRODUCT_IDS` are both empty. Nothing was changed. |

Signed-in checkout prefills the magic-link email. Guest checkout can still pay; Premium unlocks when that person signs in with the **same email Stripe charged**.

### Edge Functions

| Function | JWT | Role |
| --- | --- | --- |
| `stripe-webhook` | `verify_jwt=false` | Stripe signature required |
| `billing-status` | `verify_jwt=true` | Reads `billing_statuses` for the signed-in user |
| `account-actions` | `verify_jwt=true` | Deletes the signed-in user after cancelling Focus Advantage billing |

Webhook URL (exact):

`https://zsswidmafowdlwymuide.supabase.co/functions/v1/stripe-webhook`

### Secrets (Supabase Edge Functions — not `VITE_*`)

```bash
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_... STRIPE_SECRET_KEY=sk_...
```

`STRIPE_SECRET_KEY` is required by `stripe-webhook` for every tombstone customer GET, not only when an email is missing from the payload. Without `STRIPE_SECRET_KEY` (and without `STRIPE_API_KEY` as a fallback), billing events return 500 and Stripe retries. `account-actions` reads `STRIPE_SECRET_KEY` only.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform for both functions.

Deploy checklist:

| Function | Required secrets |
| --- | --- |
| `stripe-webhook` | `STRIPE_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY` |
| `account-actions` | `STRIPE_SECRET_KEY`, `ACCOUNT_ACTIONS_ENABLED` (`true` to run), and at least one of `FA_STRIPE_PRICE_IDS` or `FA_STRIPE_PRODUCT_IDS` |

### Tests

```bash
deno test --allow-env supabase/functions/account-actions/ supabase/functions/stripe-webhook/retention_test.ts supabase/functions/stripe-webhook/webhook_apply_test.ts
```

### Merge order with PR #12

PR #12 (`cursor/stripe-webhook-event-ordering-e030`) conflicts on `supabase/functions/stripe-webhook/index.ts`. This PR moved the billing write from that file into `process.ts`. Whichever PR merges second must re-apply the tombstone and retention guard onto the surviving webhook handler and re-run the tests that prove it:

- `supabase/functions/stripe-webhook/retention_test.ts` — pay-before-signup still writes; a same-second rebuy clears the tag; invoice, updated, and deleted skip at or before the deletion second; a missing or unparseable `fa_account_deleted_at` skips; an unresolved `created` retries unless the subscription is a 404; a failed customer GET retries.
- `supabase/functions/stripe-webhook/webhook_apply_test.ts` — a customer GET failure returns 500 and writes nothing; a missing Stripe secret does the same; `invoice.paid` skips a 404 and retries other lookup failures; a tagged invoice with no subscription id skips; `parent.subscription_details.subscription` is used when `object.subscription` is absent.

### Deploy

```bash
supabase db push
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy billing-status
```

Or paste `supabase/migrations/20260909021700_billing_rls_and_indexes.sql` in the SQL editor. Deploy `stripe-webhook` with **Verify JWT** turned **off**. Deploy `billing-status` with **Verify JWT** turned **on**.

### Stripe Dashboard webhook

This repo does **not** register the endpoint. After deploy, in the Focus Advantage Stripe account → Developers → Webhooks:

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

- **Store IAP is not implemented.** Premium on phones still uses the existing Stripe Payment Link. That is fine for TestFlight / Play **internal** testing of the wrap, **not** for App Store production billing. Apple IAP is required before a public App Store Premium. See [docs/IOS_TESTFLIGHT.md](docs/IOS_TESTFLIGHT.md).
- Universal Links / App Links for `https://focusadvantage.io` (and `https://focus-advantage.vercel.app`) are not configured yet. Custom-scheme return (`focusadvantage://`) is the auth path for devices.
- Live-reload (`server.url` + `cleartext`) is a local-only Capacitor tweak. Never ship it.

## Legal, support, and account deletion

Store-facing pages live in the SPA (Vercel rewrites unknown paths to `index.html`):

| Path | Purpose |
| --- | --- |
| `/privacy` | Privacy Policy |
| `/terms` | Terms of Service |
| `/support` | How to get help (`stedeim@gmail.com`) |
| `/delete-account` | Delete account / guest data |

Links appear on onboarding, sign-in, the paywall, and the signed-in account area.

Signed-in deletion tries, in order:

1. Edge Function `delete-account` (deletes the Supabase Auth user; profile and sessions cascade)
2. RPC `delete_own_account()` from the SQL migration
3. Client delete of `profiles` + `focus_sessions` the user owns, then sign-out, plus a mailto to finish auth-user removal if 1–2 are not deployed yet

Guest deletion only clears local `focus_*` storage on the device.

