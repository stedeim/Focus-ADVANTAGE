-- P0-4: signed-in users can delete the rows this app owns, and (when permitted)
-- remove their own auth.users row. profiles + focus_sessions already cascade
-- from auth.users, so deleting the auth user is enough when this function runs.

drop policy if exists "Users can delete own profile" on public.profiles;
create policy "Users can delete own profile"
  on public.profiles
  for delete
  using (auth.uid() = id);

drop policy if exists "Users can delete own sessions" on public.focus_sessions;
create policy "Users can delete own sessions"
  on public.focus_sessions
  for delete
  using (auth.uid() = user_id);

grant delete on table public.profiles to authenticated;
grant delete on table public.focus_sessions to authenticated;

-- Removes rows keyed by email: web billing state and the legacy tables.
-- Each table is checked first, so this runs whether or not a legacy table exists.
-- Callable only by the service role (the delete-account function) and by delete_own_account() below.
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

  if to_regclass('public.subscriptions') is not null and to_regclass('public.customers') is not null then
    delete from public.subscriptions
      where customer_id in (select id from public.customers where lower(email) = e);
  end if;
  if to_regclass('public.customers') is not null then
    delete from public.customers where lower(email) = e;
  end if;
  if to_regclass('public.billing_statuses') is not null then
    delete from public.billing_statuses where lower(email) = e;
  end if;

  if to_regclass('public.users') is not null
     and exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'users' and column_name = 'email') then
    if to_regclass('public.email_logs') is not null then
      execute 'delete from public.email_logs where user_id in (select id from public.users where lower(email) = $1)' using e;
    end if;
    if to_regclass('public.email_queue') is not null then
      execute 'delete from public.email_queue where user_id in (select id from public.users where lower(email) = $1)' using e;
    end if;
    execute 'delete from public.users where lower(email) = $1' using e;
  end if;
end;
$$;

revoke all on function public.purge_account_email_data(text) from public, anon, authenticated;
grant execute on function public.purge_account_email_data(text) to service_role;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  account_email text;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select email into account_email from auth.users where id = uid;
  perform public.purge_account_email_data(account_email);

  delete from public.focus_sessions where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
