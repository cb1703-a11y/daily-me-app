-- Daily Me: initial Supabase schema (replaces Firestore).
-- Run once in Supabase Dashboard -> SQL Editor (or `supabase db push`).
--
-- Firestore collection  ->  Postgres table
--   users/{uid}.isPremium  ->  profiles.is_premium   (server-managed)
--   entries                ->  entries               (one row per log entry, fields in `data` jsonb)
--   circles/{uid}          ->  circles               (one row per user: name, streak, circle membership)
--   invites                ->  invites
--   feed                   ->  feed
--   aiUsage/{key}          ->  ai_usage              (server only, no client access)
--
-- Every table has row-level security. The browser only ever uses the public
-- anon/publishable key, so these policies are what keeps users' data private.

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  display_name        text,
  is_premium          boolean not null default false,
  legacy_firebase_uid text unique,           -- set by the import script; lets old invite links keep working
  created_at          timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Users may change their display name, but never is_premium or legacy_firebase_uid.
revoke update on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Create a profile automatically for every new account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, legacy_firebase_uid)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'firebase_uid'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Map an old Firebase uid (from an invite link shared before the move) to the new user id.
create or replace function public.resolve_legacy_uid(firebase_uid text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.profiles where legacy_firebase_uid = firebase_uid;
$$;
revoke execute on function public.resolve_legacy_uid(text) from public, anon;
grant execute on function public.resolve_legacy_uid(text) to authenticated;

-- ───────────────────────── entries ─────────────────────────
create table public.entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type       text not null,                 -- meal, drink, stool, urine, sport, feeling, meds, ...
  dt         text,                          -- local date-time string the app uses for sorting/grouping
  ts         bigint,                        -- ms since epoch when logged
  data       jsonb not null default '{}',   -- the full entry object as the app uses it
  legacy_id  text unique,                   -- Firestore document id, set by the import script
  created_at timestamptz not null default now()
);
create index entries_user_dt on public.entries (user_id, dt desc);
alter table public.entries enable row level security;

create policy "entries: own rows" on public.entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ───────────────────────── circles ─────────────────────────
-- One row per user. `circles` holds the circle ids the user belongs to; a circle id is the
-- inviter's user id (same model as the Firestore version).
create table public.circles (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name       text,
  streak     int not null default 0,
  circles    uuid[] not null default '{}',
  last_seen  bigint,
  updated_at bigint
);
create index circles_circles_gin on public.circles using gin (circles);
alter table public.circles enable row level security;

-- Circle ids the current user can see: their own id plus every circle they joined.
-- security definer so it can read the caller's own row without recursing into RLS.
create or replace function public.my_circle_ids()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select array[auth.uid()] || coalesce(
    (select c.circles from public.circles c where c.user_id = auth.uid()), '{}'::uuid[]);
$$;
revoke execute on function public.my_circle_ids() from public, anon;
grant execute on function public.my_circle_ids() to authenticated;

create policy "circles: read self and circle mates" on public.circles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or user_id = any ((select public.my_circle_ids())::uuid[])   -- the circle owner (inviter)
    or circles && (select public.my_circle_ids())        -- other members of my circles
  );

create policy "circles: insert own" on public.circles
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "circles: update own" on public.circles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ───────────────────────── invites ─────────────────────────
create table public.invites (
  id        uuid primary key default gen_random_uuid(),
  from_uid  uuid references auth.users (id) on delete cascade,
  from_name text,
  to_uid    uuid references auth.users (id) on delete cascade,
  to_email  text,
  status    text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  ts        bigint,
  legacy_id text unique
);
create index invites_to_uid on public.invites (to_uid);
create index invites_to_email on public.invites (lower(to_email));
alter table public.invites enable row level security;

create policy "invites: read sent or received" on public.invites
  for select to authenticated
  using (
    from_uid = (select auth.uid())
    or to_uid = (select auth.uid())
    or lower(to_email) = lower((select auth.jwt() ->> 'email'))
  );

-- Sender creates an invite (email invite), or the recipient records an invite-link join
-- (from = the inviter in the link, to = themselves).
create policy "invites: create" on public.invites
  for insert to authenticated
  with check (from_uid = (select auth.uid()) or to_uid = (select auth.uid()));

-- Only the recipient can accept or decline.
create policy "invites: recipient responds" on public.invites
  for update to authenticated
  using (to_uid = (select auth.uid()) or lower(to_email) = lower((select auth.jwt() ->> 'email')))
  with check (to_uid = (select auth.uid()) or lower(to_email) = lower((select auth.jwt() ->> 'email')));

-- ───────────────────────── feed ─────────────────────────
create table public.feed (
  id        uuid primary key default gen_random_uuid(),
  type      text not null,
  from_uid  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_name text,
  to_uid    uuid references auth.users (id) on delete cascade,
  circle_id uuid,
  text      text,
  emoji     text,
  ts        bigint,
  legacy_id text unique
);
create index feed_circle_ts on public.feed (circle_id, ts desc);
alter table public.feed enable row level security;

create policy "feed: read own, received and circle" on public.feed
  for select to authenticated
  using (
    from_uid = (select auth.uid())
    or to_uid = (select auth.uid())
    or circle_id = any ((select public.my_circle_ids())::uuid[])
  );

create policy "feed: post as self" on public.feed
  for insert to authenticated with check (from_uid = (select auth.uid()));

-- ───────────────────────── ai_usage (server only) ─────────────────────────
-- Written only by the AI proxy with the service-role key. RLS on with no policies
-- means the browser can neither read nor write it.
create table public.ai_usage (
  key        text primary key,              -- 'user_<uuid>' or 'anon_<sessionId>'
  count      int not null default 0,
  month      text,
  updated_at timestamptz not null default now()
);
alter table public.ai_usage enable row level security;

-- Atomically count one AI message and return the new count.
create or replace function public.increment_ai_usage(p_key text, p_month text, p_reset_monthly boolean)
returns int language plpgsql security definer set search_path = '' as $$
declare new_count int;
begin
  insert into public.ai_usage as u (key, count, month)
  values (p_key, 1, p_month)
  on conflict (key) do update
    set count = case when p_reset_monthly and u.month is distinct from p_month then 1 else u.count + 1 end,
        month = p_month,
        updated_at = now()
  returning count into new_count;
  return new_count;
end $$;
revoke execute on function public.increment_ai_usage(text, text, boolean) from public, anon, authenticated;
grant execute on function public.increment_ai_usage(text, text, boolean) to service_role;

-- ───────────────────────── explicit table privileges ─────────────────────────
-- Don't rely on Supabase's "Grant API access to new tables automatically" setting
-- (off by default for new projects). RLS policies above still decide which rows.
revoke all on public.profiles, public.entries, public.circles, public.invites, public.feed, public.ai_usage from anon;
grant select on public.profiles to authenticated;            -- update is limited to display_name above
grant select, insert, update, delete on public.entries to authenticated;
grant select, insert, update on public.circles to authenticated;
grant select, insert, update on public.invites to authenticated;
grant select, insert on public.feed to authenticated;
revoke all on public.ai_usage from authenticated;            -- server only
grant all on public.profiles, public.entries, public.circles, public.invites, public.feed, public.ai_usage to service_role;
