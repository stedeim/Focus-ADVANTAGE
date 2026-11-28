# Account and email services — local candidate, not activated

## What is implemented

- Authenticated account-actions endpoint: preference read/write, UUID-keyset-paginated cloud export, server-priced Stripe checkout, customer-verified billing portal, and confirmed account deletion.
- Deletion requires verified caller JWT and a verified authentication-method timestamp within 10 minutes; refresh alone is insufficient. It cancels ongoing web subscriptions only when the user explicitly checks the cancellation option, removes this account's mapped Systeme contact, revokes refresh sessions and deletes the auth user. Profile/session/preferences/notification mappings cascade. Retained Stripe/customer billing records are not falsely described as erased.
- iPhone export uses official pinned Filesystem and Share plugins; browser export uses a local download. Cache files are removed after the share sheet closes. Added the required file-timestamp privacy API reason C617.1.
- Default-off optional preferences, service-only notification queue, scoped HMAC unsubscribe, raw-body-signed Resend bounce/complaint webhook, provider idempotency keys, per-account processing leases, bounded backoff and dead-letter status.
- Signup confirmation and magic-link HTML drafts. Supabase owns actual verification tokens and redirects.
- Stripe webhook queues eligible paid-access, payment-failure/recovery, cancellation and access-ended notices after updating billing. Actual live Stripe event compatibility and ordering still need fixture testing. Existing webhook behavior is preserved until NOTIFICATION_QUEUE_ENABLED=true.
- Systeme adapter and campaign plan: optional contacts only after consent; tags updated on preferences, sessions and reviews; daily eligibility checks; return-reminder 30-day cooldown. No live contact/tag API contract test or campaign activation has occurred.

## Required deployment configuration

| Setting | Requirement |
|---|---|
| APP_URL | https://focusadvantage.io, confirm the deployed web app and return route |
| SUPPORT_EMAIL | Owner-confirmed monitored mailbox; not yet supplied |
| EMAIL_FROM | Proposed Focus Advantage <noreply@focusadvantage.io>; confirm sender/reply identity |
| RESEND_API_KEY | Dedicated sending-only key restricted to focusadvantage.io; not created |
| RESEND_WEBHOOK_SECRET | From an approved webhook for email.bounced/email.complained; not configured |
| NOTIFICATION_WORKER_SECRET | Random secret for scheduler → worker; not generated/stored |
| UNSUBSCRIBE_SECRET | Random 32+ character HMAC key; not generated/stored |
| STRIPE_SECRET_KEY / STRIPE_API_KEY | Existing matching Stripe environment, server-only; never VITE-prefixed |
| STRIPE_PREMIUM_PRICE_ID | Verified subscription price ID for that environment; not supplied/verified |
| SYSTEME_API_KEY | Server-only key; not created/imported |
| SYSTEME_TAG_FIRST_BLOCK, SYSTEME_TAG_REVIEW, SYSTEME_TAG_RETURN, SYSTEME_TAG_WEEKLY | Dedicated numeric Focus Advantage tag IDs from reviewed inactive flows |
| SYSTEME_UNSUBSCRIBE_FIELD | Actual custom contact-field slug containing the generated preference URL |
| ACCOUNT_BILLING_LINKS_ENABLED | false until the migration and account binding are verified; enables signed-in billing lookup by stable customer identity |
| NOTIFICATION_QUEUE_ENABLED | false until schema/functions and Stripe fixture tests pass |
| NOTIFICATIONS_ENABLED | false until approved-recipient transactional delivery tests pass |
| SYSTEME_ENABLED | false until actual API contract + consent/exit/unsubscribe tests pass |
| VITE_ACCOUNT_SERVICES_ENABLED | false until account endpoints, deletion/retention policy and legal/support links are verified |
| VITE_SUPPORT_EMAIL, VITE_PRIVACY_URL, VITE_TERMS_URL | Real monitored mailbox and public HTTPS pages; owner details pending |

Do not place provider keys or worker/HMAC secrets in browser/iPhone assets. Resend domain verification is complete; SMTP connection and credentials are not configured by this feature pass. Supabase Auth SMTP is configured separately from the notification worker.

## Deployment order for approval

1. Confirm support/business/legal details and the deletion/refund/retention policy. Set up Stripe in test mode and approve one synthetic test account/recipient.
2. Review/apply 20261120030625_account_email_services.sql. This has been tested with embedded PostgreSQL, not the hosted project.
3. Deploy account-actions, notification-worker, email-events and email-unsubscribe with the documented application-layer authentication. Deploy revised billing-status (authenticated callers only) and stripe-webhook only as part of the coordinated schema/flag change. No worker flag enabled yet.
4. Create/store approved limited credentials, configure the Resend signed webhook and Supabase SMTP, and load the two auth templates with tracking disabled for auth links.
5. Configure inactive Systeme campaigns according to email/SYSTEME_CAMPAIGNS.md. Validate the documented contact/tag API contract against the account and ensure tag removal cancels pending campaign work. Do not subscribe contacts as a side effect of setup.
6. Schedule daily lifecycle eligibility checks (`select public.enqueue_lifecycle_checks()`) and an authenticated POST to notification-worker at the cadence supported by the deployment. Worker handles one job per request; monitor backlog and failed rows. Store scheduler credentials securely. Expired eighth-attempt leases move to failed for review. Do not auto-replay messages after the provider's deduplication window.
7. Test: signup on initiating device, welcome once, consent off by default, preferences, first session/review exits, unsubscribe from both app link/provider footer, bounced/complained suppression, duplicate webhook/retry, checkout identity, portal, cancellation reversal, payment recovery, complete export, deletion with no subscription/active subscription/old token, cascade and retained billing records.
8. Only after these tests enable server flags and rebuild the client with account services enabled. Keep SystemE workflows inactive until separately approved. Review Supabase organization quota and Apple signing blockers before TestFlight.

## Caveats requiring acceptance tests

- A cloud export is a paginated view, not a transactionally frozen snapshot; concurrent edits can appear at different moments. Local unsynced data is exported separately.
- Deletion spans external billing, external sequences and Auth. A partial failure returns an error without claiming full deletion; retry/support must reconcile any subscription already cancelled. No refund is automatically issued.
- One worker lease per account serializes sequence tag updates and account messages. Provider delivery and remote tag operations still require live-contract testing; unit/static checks cannot prove deliverability.
- Optional weekly email is a generic focus check-in, not a statistical summary. The personalized summary draft remains deferred until verified aggregation/template fields exist.
- The policy tests validate logic and the database tests validate SQL constraints/leases; full HTTP endpoint/provider integration is still pending.
- No production deployment, new credential, SMTP change, provider contact import, email send or paid transaction occurred.

## Operational note

Docker's local API stopped responding during the temporary test-container attempt. The two stalled client processes from this task were stopped and embedded PostgreSQL was used instead. A later bounded teardown succeeded (docker rm -f focus-account-feature-tests, exit 0); the named synthetic test container is removed. No existing project database or other container was touched.

## Verification completed in this checkout

67 automated tests pass, including five HTTP account-handler tests and two authenticated billing-privacy tests with synthetic dependencies and one embedded PostgreSQL migration/permissions/lease/cascade test. Frontend TypeScript, Vite and Capacitor sync pass. The unsigned iPhone build passes with both official export plugins; the iPhone 17 Pro JSON share sheet was visually verified and dismissed without sharing any data. Edge Functions type-check with the separate backend lockfile. Backend/provider deployment, real magic-link delivery and live billing/sequence API contracts remain unverified.

Security correction: billing-status no longer permits unauthenticated arbitrary-email lookups and no longer returns Stripe customer/subscription IDs to the client. Account management uses a service-only user→Stripe customer link; new checkouts establish it before payment. Legacy customer mappings require verified email ownership and cannot be assigned to two accounts. Confirm any historic paid accounts before activation, especially if they changed account email before this release.

## iPhone and web Premium

- Create a monthly auto-renewable product for `app.focusadvantage` in App Store Connect. Set `VITE_APPLE_PREMIUM_PRODUCT_ID` for the intended iPhone build and set the same ID as `APPLE_IAP_PRODUCT_ID` on its backend.
- Apply the account-services migration and deploy `apple-purchase`, `billing-status`, and `account-actions` together. Configure `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER_ID`, and `APPLE_IAP_PRIVATE_KEY` as backend-only secrets. Set `APPLE_IAP_ENVIRONMENT` to `Sandbox` on the test backend and `Production` on the live backend. Keep test transactions on the test backend.
- Set `APPLE_IAP_ENABLED=true` on the test backend to verify the purchase path. Test a new Apple subscription, access on the web with the same account, restore, cancellation and expiry, and a web subscription unlocking iPhone. Confirm that already-active accounts see Premium through either store and are not offered another checkout. Billing remains managed by the purchase provider.
- Verify provider notifications and final customer-facing terms and privacy links before making the purchase path available to customers.

## Premium tools

- The signed-in Premium workspace includes a calculator, planner, Morning Lock-In, Weekly Review, six-week training, analytics, and Boundary Vault. Plans, reviews, training progress, and vault notes stay in the account's workspace on the current device. Analytics uses the existing merged history of up to 50 sessions.
- Apply `20261120043243_premium_tools.sql` to an isolated test backend and deploy `premium-tools` with `billing-status`. Both use the same verified Stripe and Apple entitlement checks. The circle tables and quota function are service-role only.
- Set `OPENAI_API_KEY` as an Edge Function secret. `FOCUS_COACH_MODEL` defaults to `gpt-5.4-mini`. The coach limits accounts to 10 requests per UTC day, sends at most five recent messages with 1,000 characters each, and caps each response at 400 output tokens. Only the chat text the user chooses to enter is sent. API response storage is disabled for coach requests.
- Enable `PREMIUM_COACH_ENABLED=true` in the test backend to verify the real model response and spend. Enable `PREMIUM_CIRCLES_ENABLED=true` to test creating, joining, sharing, reporting, blocking, and leaving with two test accounts. Circles use OpenAI text moderation, require a private invitation, and allow up to eight members.
- Before enabling circles for customers, publish the support contact, define who reviews reports in `premium_circle_reports`, and verify the report, block, and removal workflows. Verify the privacy disclosures for coach and circle text processing. Keep the two network tool flags off until the required provider and acceptance tests pass.

The local integration checks ran the actual Edge Function handlers and all four migrations against embedded PostgreSQL. They used synthetic Auth records, a PostgREST fixture, and simulated Apple and OpenAI responses. They covered Stripe and Apple entitlement lookup, an expired Apple subscription, an atomic 10-request limit under concurrency, circle invitation and rotation, private feed access, moderation, and duplicate posts and reports. Hosted Supabase, Apple Sandbox, and live OpenAI usage still need verification.
