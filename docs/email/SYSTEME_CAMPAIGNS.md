# Systeme.io campaign configuration — activation withheld

Owner choice: Resend delivers authentication/account/billing; Systeme.io delivers optional sequences. No contacts or emails have been sent to Systeme.io by this implementation. No campaigns have been created or activated in the live account.

Create four dedicated Focus Advantage tags. Configure their numeric IDs as SYSTEME_TAG_FIRST_BLOCK, SYSTEME_TAG_REVIEW, SYSTEME_TAG_RETURN and SYSTEME_TAG_WEEKLY. Do not reuse tags from another product. Create a contact field for the preference/unsubscribe URL and configure its slug as SYSTEME_UNSUBSCRIBE_FIELD. Account consent is false by default.

Use full copy from FOCUS_ADVANTAGE_EMAIL_DRAFTS.md for these campaign emails:

| Tag | Entry | Delay | Copy | Exit |
|---|---|---|---|---|
| First block | Verified user opts into tips and has no completed session | 24 hours | onboarding-first-block | Remove tag / unsubscribe from campaign as soon as first session is recorded or consent is off |
| Review | Tips opted in, completed a session and has no saved review | 48 hours | onboarding-review | Remove tag / unsubscribe from campaign when review is saved or consent is off |
| Return | Reminders opted in and last completed session was 7+ days ago | Immediate | return-reminder | Remove tag / unsubscribe from campaign on renewed activity or consent off; backend enforces 30-day re-entry cooldown |
| Weekly | Weekly focus emails opted in | 7 days | Use the generic weekly check-in below | Consent off → unsubscribe and cancel pending sends; repeat only at one email per week |

Weekly check-in subject: “One task for the week ahead”

Preview: “Choose a clear next step before the week gets busy.”

Body:

What is one thing you’d like to move forward this week?

Make the next step small enough to start. Open Focus Advantage, add it to Today’s Mission, and give it a focus block.

[Open Focus Advantage](https://focusadvantage.io)

The Focus Advantage team

This is a weekly check-in, not a personalized activity report. Do not use the statistical summary draft until a verified aggregation/template-data integration exists.

## Rules that must be configured and tested before enabling

For each tag: tag-added → subscribe to its campaign. Tag-removed → unsubscribe from that campaign and cancel queued workflow tasks. Do not assume tag removal alone stops an already subscribed campaign. Keep all flows inactive while loading copy and footer details. Avoid overlapping campaigns: first-block and review are mutually exclusive in the backend; a fresh completed session removes the return tag. Configure a global optional-email frequency cap if the account supports it; otherwise keep these campaigns to the timings above and review overlap in tests.

Use the provider's native unsubscribe footer as well as the account preferences link supplied in the configured contact field. Never turn an unsubscribed provider contact back into a subscribed contact during tag synchronization. Review the provider's actual API contact/tag contract in the authenticated test environment before setting SYSTEME_ENABLED=true. Existing API documentation lookup was partially unavailable, so the adapter has not been live-contract-tested.

The verified current API overview documents server-only X-API-Key authentication. The local adapter handles email lookup, contact creation, tag changes and a custom field; its exact request/response contract still needs testing with one approved synthetic contact. Do not expose SYSTEME_API_KEY in VITE variables.

These email drafts require a monitored support address, an accurate business identity/mailing address, and working footer preference/unsubscribe links before live use. Do not use the old re-engagement function: it includes unsupported features and account-deletion threats.
