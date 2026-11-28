> Updated status: the next local account/email candidate is now implemented. See [ACCOUNT_EMAIL_DEPLOYMENT.md](ACCOUNT_EMAIL_DEPLOYMENT.md) for exactly what is built, tested, still disabled, and awaiting activation. The earlier gap inventory below is retained as the release acceptance checklist, not the latest code inventory.

# Focus Advantage launch readiness and feature plan

This is the release checklist for the mission → focus → review product. The newer local Premium candidate includes the planner, vault, and other personal tools. AI Coach and Accountability Circles need backend configuration and acceptance testing before customer availability. See [Premium tools setup](ACCOUNT_EMAIL_DEPLOYMENT.md#premium-tools).

## Implemented in this isolated checkout

- Guest and authenticated workspace boundaries, durable mission/review drafts and explicit retry states (cumulative candidate).
- Deadline-based timer start/pause/resume/reset, early finish, local history and lifecycle reconciliation (cumulative candidate).
- Completed-session outbox stored atomically with timer completion. Pending uploads are retained beyond the 50-item visible history limit, survive reload and retry on reconnect/foreground, periodically and manually. Guest state is never uploaded as an account's sessions.
- Signed-in recent cloud history fetched with owner filter, validated and merged by ID with local history without replacing an active timer. Upload acknowledgements require the originating account still to be active.
- Account tab: guest/account identity, plan, session sync state, manual refresh, sign-out and a browser-only JSON download of this device's workspace and up to 50 recent sessions. This is explicitly not a complete cloud-data export. Native file export needs a tested filesystem/share integration.
- Visible retry after a magic-link request throws. Callback errors presented to the user, including cold-start errors. Credentials accepted only on the registered native auth callback route.
- React render-error fallback with reload; does not clear stored drafts.
- 18 account/billing/lifecycle email drafts with triggers, suppressions and readiness labels in `email/FOCUS_ADVANTAGE_EMAIL_DRAFTS.md`.

## Required before internal account/billing testing

| Priority | Capability | Next implementation / verification | Gate |
|---|---|---|---|
| P0 | Reliable authentication email | Complete Resend domain verification, use a dedicated domain-scoped sending credential in Supabase SMTP, verify template URLs | Owner-approved credential setup; approved test recipient |
| P0 | Real account session + sync | Same-device magic-link exchange; save mission/review; complete session; fresh-device history; switch two synthetic test accounts | Approved test accounts; no real-user data |
| P0 | Native signing | Resolve Apple Program License Agreement, verify account/team and existing signing identity | Owner agreement review; signing authorization |
| P0 | Authenticated billing | Verify web checkout identity binding, webhook signatures/idempotency, paid access and portal session authorization | Stripe test environment; no real charge |
| P0 | Account deletion | In-app confirmation, server authentication and recent reauthentication, revoke sessions, delete auth/profile/session data, retained financial records disclosed; billing handling reviewed | Backend deployment + verified deletion/retention policy; do not expose a dead button |
| P0 | Privacy/support | Owner-confirmed support mailbox, real business identity, privacy policy and terms URLs; accessible account/help links | Missing owner details |
| P0 | Crash and network recovery | Offline/online, expired token, denied storage, stale callback, launch while backend unavailable, interrupted writes | Simulator/device checks plus regression tests |

## Email notification implementation

Do not turn draft copy into live sends before the following infrastructure is tested.

1. **Transactional queue:** server-only enqueue; unique business-event keys; recipient derived from verified account/payment identity; leased claims; bounded retries/backoff; dead-letter review. Never expose Resend credentials or queue writes to clients.
2. **Auth delivery:** Supabase owns signup/sign-in templates and one-time links. Tracking disabled for these links. Resend SMTP is delivery only.
3. **Billing delivery:** verified webhook commits entitlement first, then enqueues a notification. Deduplicate overlapping checkout/subscription/invoice events. Confirm access before paid welcome. Choose Stripe OR Resend for receipts/refunds, not both. Only server-generated per-customer portal links.
4. **Preferences:** separate service notices from optional tips, reminders and summaries. Store opt-in/category preferences per authenticated account, with RLS ownership checks. Provide working preference and one-click unsubscribe routes; suppress before every send.
5. **Deliverability:** verify provider webhook signatures, process bounce/complaint suppression, log provider ID/status without authentication tokens or private mission/review content.
6. **Lifecycle:** welcome once after first verified login; optional first-block/review tips only while eligible; inactivity cooldown; weekly summaries only from completed-session facts and the user's selected timezone.
7. **Release:** preview HTML/text/mobile/accessibility; approved-recipient test; duplicate/retry/unsubscribe tests; then explicitly approve deploying/enabling.

## Needed for a wider beta

- Server-validated cloud account export with pagination and tested native sharing, covering all owned records and clear retention scope.
- Email change/reverification UI and security notices if email changes are supported.
- Daily streak semantics based on completed-session local calendar dates; the inherited `streak` counter currently increments for each full block and should not be marketed as a verified daily streak.
- Clear distinction between a saved draft, a completed session and a server-confirmed sync. Reconcile long offline sessions, clock changes, device changes and repeated events.
- Validated sync conflict strategy for concurrent edits on multiple devices. Current dirty-field hydration preserves local drafts but is not full collaborative conflict resolution.
- Large-text/VoiceOver/reduced-motion checks; keyboard and safe-area layout; tap-target checks; empty/loading/error states; navigation persistence and accessible labels.
- Device testing: background/suspension, termination/relaunch, interrupted auth, low disk, slow network, iOS system text scaling. Native file downloads are not currently supported.
- Minimal privacy-conscious error monitoring with release tags and redaction, operational alerting, backup/restore drill and support runbook. No analytics or telemetry vendor enabled by this work.
- Billing reconciliation/ordering test suite, refund/access policy, renewal notices and subscription cancellation reversal tests.
- Supabase security-advisor findings review, especially privileges on SECURITY DEFINER functions and mutable search_path. No production security changes made in this feature pass.
- Supabase quota/billing warning needs owner review. Resend SMTP and app feature additions do not resolve organization quotas.

## Explicitly not required for the present core product

AI coaching, prediction scores, circles/community, streak-pressure notifications, vault encryption, variable pricing experiments and reward offers. Introduce them only after the core workflow and operations above are dependable.

## Release acceptance

An internal candidate must have a clean web/native build; passing automated tests; simulator smoke checks; no cross-account data exposure; an approved test user's real auth + sync round trip; working support/deletion paths; safe billing behavior; and verified signing. Email sequences require their own delivery and opt-out tests. Production deployment, credential creation, live test emails, financial transactions and uploads require the appropriate explicit authorization.

## Verification of this reliability pass

- Automated suite: 53 tests passing, including durable queue retention beyond the visible history limit, cloud-history ownership/data validation, callback route restriction, local-storage failure suppression and late account-response isolation.
- TypeScript and production Vite build pass; existing >500 kB bundle warning remains. Capacitor iOS asset copy passes.
- Unsigned iPhone simulator build succeeds using the existing isolated VerifiedDerivedData cache. Guest dashboard and new Account screen visually inspected in iPhone 17 Pro simulator.
- Added the already-declared pinned react-test-renderer test dependency to this isolated node_modules so the full existing suite could run; package manifest and lockfile were not changed by this pass.
- Live authenticated sync, SMTP delivery, full cloud export, native sharing, billing portal and deletion remain release gates; no production mutation or deployment performed.
- Build logs live one directory above this source checkout: core-features-tests.log and core-features-ios-build.log.
