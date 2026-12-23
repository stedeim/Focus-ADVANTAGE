-- PROPOSAL, NOT FOR THIS DEPLOY.
-- This file lives outside supabase/migrations, so `supabase db push` cannot apply it.
-- Applying it needs the Owner's yes.
-- The billing-status function deploy does not run this file and does not need SQL.
--
-- Idempotent. Stops authenticated users from setting their own profiles.premium_active.
-- A BEFORE INSERT OR UPDATE trigger keeps NEW.premium_active false on insert and
-- OLD.premium_active on update, unless the current role is service_role
-- (auth.role() or current_user). That is the webhook / Edge Function role.
--
-- This is stricter than 20260909021700_billing_rls_and_indexes.sql, which also
-- lets postgres and supabase_admin through. Applying this proposal replaces
-- that function. Leave it unapplied until the Owner says yes.

create or replace function public.protect_profile_premium()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') = 'service_role'
     or current_user = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.premium_active := false;
  elsif tg_op = 'UPDATE' then
    new.premium_active := old.premium_active;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_premium on public.profiles;
create trigger protect_profile_premium
  before insert or update on public.profiles
  for each row
  execute procedure public.protect_profile_premium();
