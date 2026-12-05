-- Proposal only. This file is not under supabase/migrations, so db push does
-- not apply it. save_preferences uses the table when it exists, but account
-- deletion does not. Do not apply this for account deletion.
--
-- Minimum viable delete needs no statement in this file. Live already has
-- billing_statuses, customers, subscriptions, and newsletter_signups, and the
-- function deletes those by the verified email. profiles and focus_sessions
-- already cascade from auth.users. email_preferences, account_billing_links,
-- systeme_contacts, apple_subscription_links, and purge_account_email_data
-- are absent on live; deletion does not require them.

create table if not exists public.email_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tips boolean not null default false,
  reminders boolean not null default false,
  weekly_summary boolean not null default false,
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 100),
  updated_at timestamptz not null default now()
);

alter table public.email_preferences enable row level security;

revoke all on table public.email_preferences from public, anon, authenticated;
grant all on table public.email_preferences to service_role;
