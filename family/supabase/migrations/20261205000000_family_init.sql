-- Nestly (family app): initial schema
-- Run this whole file once in the Supabase SQL Editor of the family app's own project.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  modules     jsonb not null default '{"meals": false}'::jsonb,
  created_by  uuid not null references auth.users (id),
  created_at  timestamptz not null default now()
);

create table public.members (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  role          text not null check (role in ('parent', 'teen')),
  colour        text not null default '#D9734E' check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  avatar_url    text,
  created_at    timestamptz not null default now(),
  unique (family_id, user_id)
);
create index members_user_idx on public.members (user_id);

create table public.invites (
  code        text primary key default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  family_id   uuid not null references public.families (id) on delete cascade,
  role        text not null check (role in ('parent', 'teen')),
  created_by  uuid not null references auth.users (id),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references auth.users (id),
  used_at     timestamptz
);

create table public.events (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  all_day     boolean not null default false,
  location    text,
  notes       text,
  recurrence  text,              -- RFC 5545 RRULE, e.g. FREQ=WEEKLY;BYDAY=MO
  member_ids  uuid[] not null default '{}',
  created_by  uuid references public.members (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_family_start_idx on public.events (family_id, starts_at);

create table public.lists (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  kind        text not null default 'todo' check (kind in ('shopping', 'todo', 'custom')),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index lists_family_idx on public.lists (family_id);

create table public.list_items (
  id          uuid primary key default gen_random_uuid(),
  list_id     uuid not null references public.lists (id) on delete cascade,
  family_id   uuid not null references public.families (id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 200),
  quantity    text,
  done        boolean not null default false,
  done_by     uuid references public.members (id) on delete set null,
  done_at     timestamptz,
  position    double precision not null default 0,
  added_by    uuid references public.members (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index list_items_list_idx on public.list_items (list_id, position);

create table public.chores (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  recurrence  text,              -- RRULE; null = one-off
  rotation    uuid[] not null default '{}',  -- member ids, in turn order
  points      int not null default 1 check (points between 0 and 100),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index chores_family_idx on public.chores (family_id);

create table public.chore_done (
  id          uuid primary key default gen_random_uuid(),
  chore_id    uuid not null references public.chores (id) on delete cascade,
  family_id   uuid not null references public.families (id) on delete cascade,
  member_id   uuid not null references public.members (id) on delete cascade,
  done_at     timestamptz not null default now()
);
create index chore_done_chore_idx on public.chore_done (chore_id, done_at desc);

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so policies can check membership
-- without recursing into members' own policies)
-- ---------------------------------------------------------------------------

create or replace function public.is_member(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where family_id = fid and user_id = auth.uid());
$$;

create or replace function public.is_parent(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where family_id = fid and user_id = auth.uid() and role = 'parent');
$$;

-- Create a family and make the caller its first parent.
create or replace function public.create_family(family_name text, my_name text, my_colour text default '#D9734E')
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into families (name, created_by) values (family_name, auth.uid()) returning id into fid;
  insert into members (family_id, user_id, display_name, role, colour)
    values (fid, auth.uid(), my_name, 'parent', my_colour);
  insert into lists (family_id, name, kind, position) values
    (fid, 'Shopping', 'shopping', 0),
    (fid, 'To do', 'todo', 1);
  return fid;
end;
$$;

-- Parents create invite codes (role parent or teen).
create or replace function public.create_invite(fid uuid, invite_role text)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_parent(fid) then raise exception 'only parents can invite'; end if;
  insert into invites (family_id, role, created_by) values (fid, invite_role, auth.uid()) returning code into c;
  return c;
end;
$$;

-- Join a family with an invite code.
create or replace function public.join_family(invite_code text, my_name text, my_colour text default '#8FA98B')
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from invites
    where code = upper(trim(invite_code)) and used_at is null and expires_at > now()
    for update;
  if not found then raise exception 'invite code is invalid or expired'; end if;
  insert into members (family_id, user_id, display_name, role, colour)
    values (inv.family_id, auth.uid(), my_name, inv.role, my_colour)
    on conflict (family_id, user_id) do nothing;
  update invites set used_by = auth.uid(), used_at = now() where code = inv.code;
  return inv.family_id;
end;
$$;

revoke all on function public.create_family(text, text, text) from public, anon;
revoke all on function public.create_invite(uuid, text) from public, anon;
revoke all on function public.join_family(text, text, text) from public, anon;
grant execute on function public.create_family(text, text, text) to authenticated;
grant execute on function public.create_invite(uuid, text) to authenticated;
grant execute on function public.join_family(text, text, text) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_parent(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.families           enable row level security;
alter table public.members            enable row level security;
alter table public.invites            enable row level security;
alter table public.events             enable row level security;
alter table public.lists              enable row level security;
alter table public.list_items         enable row level security;
alter table public.chores             enable row level security;
alter table public.chore_done         enable row level security;
alter table public.push_subscriptions enable row level security;

-- families: members read, parents update. Created only through create_family().
create policy families_read   on public.families for select to authenticated using (is_member(id));
create policy families_update on public.families for update to authenticated using (is_parent(id)) with check (is_parent(id));

-- members: everyone in the family sees each other; you edit yourself; parents edit/remove anyone.
create policy members_read   on public.members for select to authenticated using (is_member(family_id));
create policy members_update on public.members for update to authenticated
  using (user_id = auth.uid() or is_parent(family_id))
  with check (
    is_parent(family_id)
    or (user_id = auth.uid() and role = (select m.role from public.members m where m.id = members.id))
  );
create policy members_delete on public.members for delete to authenticated using (is_parent(family_id));

-- invites: parents only.
create policy invites_read on public.invites for select to authenticated using (is_parent(family_id));
create policy invites_delete on public.invites for delete to authenticated using (is_parent(family_id));

-- Shared family content: every member (parent or teen) can read and write.
create policy events_all on public.events for all to authenticated
  using (is_member(family_id)) with check (is_member(family_id));
create policy lists_all on public.lists for all to authenticated
  using (is_member(family_id)) with check (is_member(family_id));
create policy list_items_all on public.list_items for all to authenticated
  using (is_member(family_id)) with check (
    is_member(family_id)
    and family_id = (select l.family_id from public.lists l where l.id = list_id)
  );
-- chores: parents manage, everyone reads.
create policy chores_read  on public.chores for select to authenticated using (is_member(family_id));
create policy chores_write on public.chores for all to authenticated
  using (is_parent(family_id)) with check (is_parent(family_id));
-- chore_done: anyone in the family can tick a chore; parents can undo any, others only their own.
create policy chore_done_read   on public.chore_done for select to authenticated using (is_member(family_id));
create policy chore_done_insert on public.chore_done for insert to authenticated with check (
  is_member(family_id)
  and family_id = (select c.family_id from public.chores c where c.id = chore_id)
  and family_id = (select m.family_id from public.members m where m.id = member_id)
);
create policy chore_done_delete on public.chore_done for delete to authenticated using (
  is_parent(family_id)
  or member_id in (select m.id from public.members m where m.user_id = auth.uid())
);

-- push subscriptions: your own only.
create policy push_own on public.push_subscriptions for all to authenticated
  using (member_id in (select m.id from public.members m where m.user_id = auth.uid()))
  with check (member_id in (select m.id from public.members m where m.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants (Supabase no longer grants new tables to API roles automatically)
-- ---------------------------------------------------------------------------

grant select on public.families to authenticated;
grant update (name, modules) on public.families to authenticated;
grant select, delete on public.members to authenticated;
grant update (display_name, colour, avatar_url, role) on public.members to authenticated;
grant select, delete on public.invites to authenticated;
grant select, insert, update, delete on public.events, public.lists, public.list_items,
  public.chores, public.chore_done, public.push_subscriptions to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: lists, events and chores update live on every phone
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.list_items, public.lists, public.events, public.chores, public.chore_done;
