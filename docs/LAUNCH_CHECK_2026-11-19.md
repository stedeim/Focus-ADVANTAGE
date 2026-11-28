# Focus Advantage launch checkpoint · 19 November 2026

This is a local, undeployed source checkpoint, not a store-ready release.

## Source and host verified

- Repository: `stedeim/Focus-ADVANTAGE`, base `fbd3ad7b66a4e3acd927639de195a5f0770ce214`.
- GitHub reports this repository as public. `stedeim/FocusOS` is a separate empty repository.
- `https://focusadvantage.io/` resolves to Vercel project `focus-advantage`, project ID `prj_8elzAzUETL76S1VPwDUebqjKCjgP`.
- Vercel's production deployment is `dpl_47cLkGakvHCLDm4RLDHGcL7SopjU`, built from older commit `32041868a71bb59a38da538533ef2a3e155dcad8`. It does not prove newer repository changes have shipped.
- Public live guest flow was exercised without creating an account. A paused timer at 23:44 reset to 25:00 after Home → Focus. This defect is the first repair in this checkpoint.

## Changes

- Timer state is above tab views and uses elapsed-time deadlines rather than callback counts. A running timer survives navigation, refresh and delayed lifecycle callbacks; pause preserves exact remaining time.
- Active timer and recent session history are stored under separate guest/account keys. Finishing early records actual elapsed focus, not a false 25-minute block. Full blocks retain the existing completed-block counter behavior.
- History records are bounded (50 retained, 10 displayed). The UI explicitly describes history as device-local. It does not claim to fetch past sessions from Supabase.
- Completion and history persist together before completion side effects. Failed storage writes retain in-memory work and retry, with a visible warning. Refreshing while storage remains unavailable can still lose unsaved local progress.
- Web Locks serialize same-origin timer transitions where supported. Older WebViews without Web Locks have best-effort cross-tab synchronization, not an exactly-once guarantee. Cloud inserts carry a stable session UUID, relying on the existing `focus_sessions.id` primary key to reject duplicate rows. This has not been exercised against live Supabase.
- Timer circle scales to its available width and long mission text wraps. Actual 320px/large-text/device rendering is still a required check.
- Native purchase prompts and Stripe redirect are guarded off. Web billing is unchanged. This is not an implementation of Apple or Google in-app billing.
- Invalid local iOS `https` scheme removed. Native URL callback remains `focusadvantage://auth/callback`. Native runbooks corrected to Xcode 26+ and Swift Package Manager.

## Verification and limits

- Dependencies installed from the existing npm lockfile with lifecycle scripts disabled. No credentials or production environment values were copied.
- `npm test`: 48 passing tests (24 timer/model-hook cases and 24 workspace, profile-service, session, Premium and save-state regression cases). The renderer emits its upstream deprecation warning; no tests fail.
- `npm run lint` is TypeScript for the existing live MVP path only. Unused historical screens remain excluded by the existing tsconfig.
- `npm run build` succeeds with no Supabase credentials, so it validates guest-capable web bundling, not real cloud login/billing.
- The browser service could not connect to the loopback preview (`ERR_CONNECTION_REFUSED`). Already-installed Chromium/Playwright was also attempted in a disposable profile; the host denied its required socket with `EPERM`, including the approved retry. No local UI screenshot or completed browser smoke is claimed.
- No native compilation, signed artifact, emulator/device run, authenticated cloud journey, purchase, deployment, store upload or submission was performed.

## Before a mobile test build

1. Android: provide Java 21 JDK (this cloud has a runtime but no `javac`) and Android SDK 36/build tools. No SDK, `adb` or `sdkmanager` was found here. Verify app identity `app.focusadvantage` and existing upload identity before signing. Do not generate replacement signing keys casually.
2. iOS: connected Mac, Xcode 26+, developer team, signing and device/simulator validation. Source has a committed SPM project, iOS 15 minimum and build 1, but an empty signing team.
3. Run `npm run cap:sync` with deliberately approved non-production app configuration, inspect packaged config/assets, and build/run the actual phone apps. A guest-only bundle is possible without cloud credentials, but cannot validate magic links or cross-device save.
4. Verify native launch/safe areas, keyboard, accessibility text sizes, sleep/background/resume, auth callback and sign-out ownership. Check both portrait and relevant device sizes. Keep testing free of live Stripe payment attempts.

## Separate launch gates

- Account isolation and truthful cloud-save status are repaired in this local source, not production. Actual authenticated browser/Supabase validation remains required before deploying this repair.
- Premium promises deeper history/insights, but the live MVP does not expose the unused analytics screens. Review the paid offer against delivered functionality before promoting paid conversion.
- Native account creation is possible through magic links; account deletion and privacy/data-safety disclosures remain review gates. No deletion flow or live legal/privacy verification was added here.
- No committed web manifest/service worker was found. Mobile meta tags and Capacitor projects do not by themselves establish an installable PWA.
- Google Play's 12 opted-in testers for 14 continuous days applies to personal accounts created after 13 November 2023. Verify the actual account's gate and track before promising production by 27 November. A 15-person genuine opt-in buffer is a plan, not completed testing.
- Store account records, listing declarations, reviewer access, store screenshots and publication approval remain separate from this code checkpoint.

## Account-boundary repair, compared with exact live source

Read-only comparison against `32041868a71bb59a38da538533ef2a3e155dcad8` confirmed the same code paths in the live deployment baseline: global local mission/review/onboarding/streak were supplied to whichever account signed in, null cloud fields did not clear old values, Premium could remain true from an earlier owner, and failed profile reads were conflated with missing rows. The UI claimed cloud save without a confirmed update. This is a source-proven risk, **not observed disclosure of a real user's data**. No production account-switch experiment or other-user data access was performed.

The local repair:

- Separates guest and authenticated UUID workspace drafts. Rendering immediately blanks the former owner on account change, before asynchronous hydration. Late A load/save/billing responses and stale callbacks cannot mutate B.
- Treats authoritative null/false/zero values as clear values, not missing knowledge. Only explicitly dirty fields already stored under that same owner may override remote data and retry to that owner.
- Preserves old global keys without automatic account migration. A recognized legacy guest draft can be restored through an explicit local-only button, with replacement warning. Ambiguous legacy account data is left untouched, not reassigned.
- Distinguishes a failed profile read from a successful missing-row read. New profiles are inserted with authenticated identity only, never upserted using device globals. Profile updates exclude identity and billing fields and succeed only on a confirmed matching row.
- Shows pending, confirmed, failed and device-storage-failure states truthfully. Failed drafts remain owner-scoped with explicit retry. Focus-session insertion no longer races mission/streak profile updates.
- Clears Premium for sign-out, owner switch, false/null and failed lookups. Old local flags and writable profile fields cannot grant the paid UI. Supabase sign-out errors are surfaced; stale initial session restoration cannot reverse a newer auth event.
- Retains the native no-Stripe guards. This is not native in-app purchasing or a backend RLS/security configuration change.

Tests use synthetic sessions, profile responses, storage and renderer fixtures only. They cover A→B, sign-out, delayed responses, clean-cache null clearing, same-owner dirty drafts, rejected/zero-row writes, billing false/null and cloud-save failure/retry. Real backend row policies and billing entitlement enforcement remain unverified here.

## Web-only release gate, independent of stores

The web account-boundary fix should not wait for Apple/Google approval, but source tests alone are not enough to claim it is safely live.

1. Review the release candidate and its full difference from production. The isolated branch starts at `fbd3ad7b66a4e3acd927639de195a5f0770ce214`; main already contains later native/billing changes absent from the deployed `32041868a71bb59a38da538533ef2a3e155dcad8`. Do not blindly promote all of main as a narrow hotfix.
2. Obtain authorization to push/create a non-production preview in the existing Vercel project. Verify its access protection before loading any account test data. The 19 November read-only inventory returned four production deployments and no existing preview for this candidate; project metadata did not establish access protection. No preview URL for this fix exists yet.
3. Exercise guest start/pause/resume/finish/history, desktop and narrow/large-text views, refresh/background lifecycle, synthetic owner A→B and sign-out, null/false reset, failed cloud read/write/retry and confirmed-save labels in an actual browser. Use only owner-authorized test accounts or controlled fixtures, not other users. A configured staging test additionally needs approved non-production Supabase access; none was copied or created.
4. Verify production build configuration and backend owner policies using authorized read-only access. No schema migration is required by this frontend patch. Preserve old local keys and avoid silent guest-to-account import.
5. With that evidence and explicit deployment approval, promote the reviewed web candidate and verify the served commit. Record the new immutable deployment before any further changes.

Exact existing rollback reference: `dpl_47cLkGakvHCLDm4RLDHGcL7SopjU`, `https://focus-advantage-aaj2hlmqs-stedeim-7835s-projects.vercel.app`, source `32041868a71bb59a38da538533ef2a3e155dcad8`. It is the current production snapshot, **not a security-safe fallback**, because it contains the defect. The preceding deployment `dpl_8kfatGc9Kjo4FGcsryuWQFmJ2sPW` uses the identical source. Older versions were not certified safe. If a release regresses, decide an explicitly approved containment strategy rather than silently restoring the known-risk account behavior.

## Connected Windows and preview limits

A read-only tool inventory on the connected Windows computer found Node 22.23.2, npm 10.9.8, Git, Chrome and Edge. No Java/Javac/ADB/sdkmanager was found on PATH or JDK/Android SDK/Android Studio in the checked usual locations. No Playwright installation/cache was found in checked locations. That environment exposes read-only execution, so no new preview/browser automation files or build output were written there. User UI was not opened or interrupted. A Mac was not available in the environment inventory.

Cloud Chromium exists but its socket permission failure blocks an actual local browser run; the browser service cannot reach this executor's loopback preview. Creating a tunnel or remote preview would require a new authorized action and was not used as a workaround. No code was uploaded, pushed or deployed in this checkpoint.
