-- Local release candidate only. Apply after reviewing deployment configuration.
create table public.email_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tips boolean not null default false,
  reminders boolean not null default false,
  weekly_summary boolean not null default false,
  timezone text not null default 'UTC' check (length(timezone) between 1 and 100),
  updated_at timestamptz not null default now()
);
alter table public.email_preferences enable row level security;
create policy "Read own preferences" on public.email_preferences for select to authenticated using ((select auth.uid()) = user_id);
-- Writes go through the authenticated endpoint so invalid zones and sync events cannot bypass validation.
revoke all on public.email_preferences from public, anon, authenticated;
grant select on public.email_preferences to authenticated;
grant all on public.email_preferences to service_role;

create table public.notification_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  business_key text not null unique,
  template text not null check (template in ('welcome','premium_active','payment_failed','payment_recovered','cancellation','access_ended','systeme_sync')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','sent','suppressed','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  lease_id uuid,
  provider_id text unique,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notification_queue_due on public.notification_queue (status, available_at);
alter table public.notification_queue enable row level security;
revoke all on public.notification_queue from public, anon, authenticated;
grant all on public.notification_queue to service_role;

create table public.email_suppressions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null check (reason in ('bounce','complaint')),
  created_at timestamptz not null default now()
);
alter table public.email_suppressions enable row level security;
revoke all on public.email_suppressions from public, anon, authenticated;
grant all on public.email_suppressions to service_role;

create table public.systeme_contacts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  contact_id bigint not null unique,
  synced_tags jsonb not null default '[]'::jsonb,
  last_return_enrolled_at timestamptz
);
alter table public.systeme_contacts enable row level security;
revoke all on public.systeme_contacts from public, anon, authenticated;
grant all on public.systeme_contacts to service_role;

create or replace function public.claim_notification_jobs(batch_size integer default 10)
returns setof public.notification_queue language sql security definer set search_path = '' as $$
  with exhausted as (update public.notification_queue set status='failed', last_error='Worker lease expired after final attempt; review required.' where status='processing' and locked_until < now() and attempts >= 8 returning id)
  update public.notification_queue q
  set status='processing', attempts=q.attempts+1, locked_until=now()+interval '10 minutes', lease_id=gen_random_uuid()
  where q.id in (
    select candidate.id from public.notification_queue candidate
    where candidate.id in (
      select distinct on (pending.user_id) pending.id from public.notification_queue pending
      where (pending.status='pending' or (pending.status='processing' and pending.locked_until < now()))
        and pending.available_at <= now() and pending.attempts < 8
        and not exists (select 1 from public.notification_queue busy
          where busy.user_id=pending.user_id and busy.status='processing' and busy.locked_until >= now())
      order by pending.user_id, pending.created_at, pending.id
    ) order by candidate.created_at, candidate.id for update skip locked
    limit least(greatest(batch_size,1),25)
  ) returning q.*;
$$;
revoke all on function public.claim_notification_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_notification_jobs(integer) to service_role;

create or replace function public.enqueue_account_welcome()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and (tg_op='INSERT' or old.email_confirmed_at is null) then
    insert into public.notification_queue(user_id,business_key,template)
    values(new.id,'welcome:'||new.id::text,'welcome') on conflict(business_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.enqueue_account_welcome() from public, anon, authenticated;
create trigger account_welcome after insert or update of email_confirmed_at on auth.users
for each row execute function public.enqueue_account_welcome();

create or replace function public.enqueue_sequence_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
declare account_id uuid;
begin
  if tg_table_name='focus_sessions' then account_id=new.user_id;
  elsif tg_table_name='profiles' then account_id=new.id;
  else account_id=new.user_id;
  end if;
  insert into public.notification_queue(user_id,business_key,template)
  values(account_id,'preferences:'||gen_random_uuid()::text,'systeme_sync');
  return new;
end;
$$;
revoke all on function public.enqueue_sequence_sync() from public, anon, authenticated;
create trigger preference_sequence_sync after insert or update on public.email_preferences for each row execute function public.enqueue_sequence_sync();
create trigger session_sequence_sync after insert on public.focus_sessions for each row execute function public.enqueue_sequence_sync();
create trigger review_sequence_sync after update of last_review on public.profiles for each row execute function public.enqueue_sequence_sync();

-- Scheduler entry point; the owner invokes this before the worker once a day.
create or replace function public.enqueue_lifecycle_checks()
returns void language sql security definer set search_path = '' as $$
  insert into public.notification_queue(user_id,business_key,template)
  select user_id,'lifecycle:'||user_id::text||':'||current_date::text,'systeme_sync'
  from public.email_preferences where tips or reminders or weekly_summary
  on conflict(business_key) do nothing;
$$;
revoke all on function public.enqueue_lifecycle_checks() from public, anon, authenticated;
grant execute on function public.enqueue_lifecycle_checks() to service_role;

-- Stable server-owned billing identity survives account email changes.
create table public.account_billing_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text not null unique
);
alter table public.account_billing_links enable row level security;
revoke all on public.account_billing_links from public, anon, authenticated;
grant all on public.account_billing_links to service_role;

create table public.apple_subscription_links (
  original_transaction_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade
);
create index apple_subscription_links_user_id_idx on public.apple_subscription_links(user_id);
alter table public.apple_subscription_links enable row level security;
revoke all on public.apple_subscription_links from public, anon, authenticated;
grant all on public.apple_subscription_links to service_role;
