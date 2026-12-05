-- F2: remember which Stripe event.created was last applied to each subscription.
-- A late, older customer.subscription.* delivery must not overwrite newer state.
-- Additive and idempotent. Apply before deploying the stripe-webhook function
-- that writes this column. Do not run this against production from the change
-- that added the file; deploy it with the webhook when ready.

alter table public.subscriptions
  add column if not exists last_applied_event_created timestamptz;

comment on column public.subscriptions.last_applied_event_created is
  'Stripe event.created (timestamptz) of the last event applied to this subscription. Older events must not overwrite newer billing state.';
