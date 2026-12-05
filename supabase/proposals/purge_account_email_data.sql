-- Proposal only. This file is not under supabase/migrations, so db push does
-- not apply it. Account deletion does not call this function and keeps working
-- without it. The edge function purges the same rows itself.
-- Idempotent: create or replace, then re-apply the grants.

create or replace function public.purge_account_email_data(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e text := lower(btrim(coalesce(p_email, '')));
begin
  if e = '' then
    return;
  end if;

  if to_regclass('public.subscriptions') is not null then
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'email'
    ) then
      execute 'delete from public.subscriptions where lower(email) = $1' using e;
    end if;
    if to_regclass('public.customers') is not null and exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'customer_id'
    ) then
      execute
        'delete from public.subscriptions where customer_id in (select id from public.customers where lower(email) = $1)'
        using e;
    end if;
  end if;

  if to_regclass('public.customers') is not null then
    delete from public.customers where lower(email) = e;
  end if;

  if to_regclass('public.billing_statuses') is not null then
    delete from public.billing_statuses where lower(email) = e;
  end if;

  if to_regclass('public.newsletter_signups') is not null and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'newsletter_signups' and column_name = 'email'
  ) then
    execute 'delete from public.newsletter_signups where lower(email) = $1' using e;
  end if;

  if to_regclass('public.email_queue') is not null and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'email_queue' and column_name = 'email'
  ) then
    execute 'delete from public.email_queue where lower(email) = $1' using e;
  end if;
  if to_regclass('public.email_logs') is not null and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'email_logs' and column_name = 'email'
  ) then
    execute 'delete from public.email_logs where lower(email) = $1' using e;
  end if;
  if to_regclass('public.users') is not null and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'users' and column_name = 'email'
  ) then
    execute 'delete from public.users where lower(email) = $1' using e;
  end if;

  if to_regclass('public.email_preferences') is not null then
    delete from public.email_preferences
    where user_id in (select id from auth.users where lower(email) = e);
  end if;
  if to_regclass('public.account_billing_links') is not null then
    delete from public.account_billing_links
    where user_id in (select id from auth.users where lower(email) = e);
  end if;
  if to_regclass('public.systeme_contacts') is not null then
    delete from public.systeme_contacts
    where user_id in (select id from auth.users where lower(email) = e);
  end if;
  if to_regclass('public.apple_subscription_links') is not null then
    delete from public.apple_subscription_links
    where user_id in (select id from auth.users where lower(email) = e);
  end if;
end;
$$;

revoke all on function public.purge_account_email_data(text) from public, anon, authenticated;
grant execute on function public.purge_account_email_data(text) to service_role;
