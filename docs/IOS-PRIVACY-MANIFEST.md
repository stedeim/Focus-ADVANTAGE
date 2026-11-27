# iOS privacy manifest (PrivacyInfo.xcprivacy)

Updated 2026-11-27 during Phase 2 prep. The previous manifest declared no collected data, which did not match the app.

`NSPrivacyTracking` is false: the iOS binary does not include advertising or analytics SDKs. Re-engagement email open/click tracking lives in a Supabase Edge Function, not in this app binary; disclose it in the privacy policy (Owner decision 7), not as App Tracking in this file.

| Apple type | What the app actually stores or looks up | Evidence |
|---|---|---|
| EmailAddress | Magic-link email; `profiles.email` | `src/components/Auth.tsx`, `src/services/cloudProfile.ts` |
| Name | Optional display name on the sign-in form, stored on `profiles.name` | `Auth.tsx` name field; `displayNameFromUser`; migration `profiles.name` |
| UserID | Supabase auth `user.id` | `useSupabaseSession`, `cloudProfile.ts` |
| OtherUserContent | Mission, review note, onboarding answers, session mission text | `workspaceStore.ts`, `focusSession.ts`, `cloudProfile.ts` |
| ProductInteraction | Completed focus sessions and the current streak counter | `focusSession.ts`, `App.tsx` streak increment |
| PurchaseHistory | Premium status via `billing-status` (includes Stripe customer/subscription IDs on the server response) | `src/services/billing.ts`, `usePremiumAccess.ts` |

All of the above are linked to the signed-in user, are not used for tracking as Apple defines it, and are collected for app functionality. UserDefaults access (CA92.1) is unchanged: same-app settings.

This file is not a substitute for the App Store privacy nutrition label, Play Data safety answers, or a published privacy policy.
