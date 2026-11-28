create table public.premium_circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  invite_code uuid not null unique default gen_random_uuid()
);

create table public.premium_circle_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  circle_id uuid not null references public.premium_circles(id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 1 and 32),
  unique (circle_id, user_id)
);

create table public.premium_circle_posts (
  id uuid primary key,
  circle_id uuid not null,
  author_id uuid not null,
  text text not null check (char_length(btrim(text)) between 1 and 400),
  created_at timestamptz not null default now(),
  foreign key (circle_id, author_id) references public.premium_circle_members(circle_id, user_id) on delete cascade
);
create index premium_circle_posts_feed_idx on public.premium_circle_posts(circle_id, created_at desc, id desc);
create index premium_circle_posts_author_idx on public.premium_circle_posts(circle_id, author_id);

create table public.premium_circle_blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index premium_circle_blocks_blocked_idx on public.premium_circle_blocks(blocked_id);

create table public.premium_circle_reports (
  post_id uuid not null,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, reporter_id),
  check (reporter_id <> author_id)
);
create index premium_circle_reports_reporter_idx on public.premium_circle_reports(reporter_id);
create index premium_circle_reports_author_idx on public.premium_circle_reports(author_id);

create table public.premium_coach_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day date not null,
  turns integer not null check (turns between 1 and 10)
);

alter table public.premium_circles enable row level security;
alter table public.premium_circle_members enable row level security;
alter table public.premium_circle_posts enable row level security;
alter table public.premium_circle_blocks enable row level security;
alter table public.premium_circle_reports enable row level security;
alter table public.premium_coach_usage enable row level security;

revoke all on public.premium_circles, public.premium_circle_members, public.premium_circle_posts,
  public.premium_circle_blocks, public.premium_circle_reports, public.premium_coach_usage from public, anon, authenticated;
grant select, insert, update, delete on public.premium_circles, public.premium_circle_members, public.premium_circle_posts,
  public.premium_circle_blocks, public.premium_circle_reports, public.premium_coach_usage to service_role;

create function public.create_premium_circle(p_user uuid, p_name text, p_alias text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare new_circle uuid;
begin
  if exists(select 1 from public.premium_circle_members where user_id = p_user) then
    return false;
  end if;
  insert into public.premium_circles(owner_id, name) values(p_user, p_name) returning id into new_circle;
  insert into public.premium_circle_members(user_id, circle_id, alias) values(p_user, new_circle, p_alias);
  return true;
exception when unique_violation then
  return false;
end;
$$;

create function public.join_premium_circle(p_user uuid, p_code uuid, p_alias text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare target uuid;
begin
  select id into target from public.premium_circles where invite_code = p_code for update;
  if target is null or (select count(*) from public.premium_circle_members where circle_id = target) >= 8 then
    return false;
  end if;
  insert into public.premium_circle_members(user_id, circle_id, alias) values(p_user, target, p_alias)
    on conflict (user_id) do nothing;
  return found;
end;
$$;

create function public.reserve_premium_coach_turn(p_user uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare today date := (now() at time zone 'UTC')::date;
begin
  insert into public.premium_coach_usage(user_id, day, turns) values(p_user, today, 1)
    on conflict (user_id) do update set
      day = excluded.day,
      turns = case when premium_coach_usage.day < excluded.day then 1 else premium_coach_usage.turns + 1 end
    where premium_coach_usage.day < excluded.day
       or (premium_coach_usage.day = excluded.day and premium_coach_usage.turns < 10);
  return found;
end;
$$;

revoke all on function public.create_premium_circle(uuid, text, text), public.join_premium_circle(uuid, uuid, text),
  public.reserve_premium_coach_turn(uuid) from public, anon, authenticated;
grant execute on function public.create_premium_circle(uuid, text, text), public.join_premium_circle(uuid, uuid, text),
  public.reserve_premium_coach_turn(uuid) to service_role;
