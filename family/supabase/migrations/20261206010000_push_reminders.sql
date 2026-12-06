-- Push reminders (events and chores) for Nestly.
-- Run the whole file once in the Supabase SQL editor. It is safe to run again.

-- Also covers the earlier "assign to-dos" change, in case it was not run yet.
alter table public.list_items add column if not exists assigned_to uuid references public.members (id) on delete set null;
create index if not exists list_items_assigned_to_idx on public.list_items (assigned_to);

-- Each phone remembers its time zone and language, so reminders arrive at the right local time.
alter table public.push_subscriptions add column if not exists tz text not null default 'Europe/Berlin';
alter table public.push_subscriptions add column if not exists lang text not null default 'de';

-- Private settings: a secret for the 5-minute timer, the push keys (created automatically on the
-- first run) and when the last run happened. No app user can read this table.
create table if not exists public.push_config (
  id            int primary key default 1 check (id = 1),
  secret        text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  vapid_public  text,
  vapid_private text,
  last_run      timestamptz
);
alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated;
insert into public.push_config (id) values (1) on conflict (id) do nothing;

-- The public push key, needed by phones to switch reminders on (null until the first run).
create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = public as $$
  select vapid_public from push_config where id = 1
$$;

-- Called by the reminder server every 5 minutes. Returns the time window to cover since the last
-- run, the push keys and everything needed to work out which reminders are due.
create or replace function public.push_run(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg push_config;
  v_from timestamptz;
  fams uuid[];
begin
  select * into cfg from push_config where id = 1 for update;
  if cfg.secret is distinct from p_secret then raise exception 'not allowed'; end if;
  v_from := greatest(coalesce(cfg.last_run, now() - interval '5 minutes'), now() - interval '15 minutes');
  update push_config set last_run = now() where id = 1;
  select coalesce(array_agg(distinct m.family_id), '{}') into fams
    from push_subscriptions s join members m on m.id = s.member_id;
  return jsonb_build_object(
    'from', v_from, 'to', now(),
    'vapid_public', cfg.vapid_public, 'vapid_private', cfg.vapid_private,
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
                'tz', s.tz, 'lang', s.lang, 'member_id', s.member_id, 'family_id', m.family_id))
              from push_subscriptions s join members m on m.id = s.member_id), '[]'),
    'members', coalesce((select jsonb_agg(to_jsonb(x)) from members x where x.family_id = any(fams)), '[]'),
    'events', coalesce((select jsonb_agg(to_jsonb(x)) from events x where x.family_id = any(fams)), '[]'),
    'chores', coalesce((select jsonb_agg(to_jsonb(x)) from chores x where x.family_id = any(fams) and x.active), '[]'),
    'chore_done', coalesce((select jsonb_agg(to_jsonb(x)) from chore_done x where x.family_id = any(fams)), '[]')
  );
end $$;

-- Stores the push keys the first time (they never change afterwards).
create or replace function public.push_set_keys(p_secret text, p_public text, p_private text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update push_config set vapid_public = p_public, vapid_private = p_private
   where id = 1 and secret = p_secret and vapid_public is null;
end $$;

-- Removes a phone whose subscription expired (for example after the app was deleted).
create or replace function public.push_drop(p_secret text, p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from push_config where id = 1 and secret = p_secret) then raise exception 'not allowed'; end if;
  delete from push_subscriptions where endpoint = p_endpoint;
end $$;

revoke all on function public.push_public_key(), public.push_run(text), public.push_set_keys(text, text, text),
  public.push_drop(text, text) from public;
grant execute on function public.push_public_key() to authenticated;
grant execute on function public.push_run(text), public.push_set_keys(text, text, text), public.push_drop(text, text) to anon;

-- Timer: every 5 minutes Supabase asks the Nestly server to send due reminders.
-- Skipped automatically where pg_cron / pg_net are not available (for example in CI).
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule('nestly-reminders', '*/5 * * * *', $job$
      select net.http_post(
        url := 'https://nestly-boos.vercel.app/api/reminders',
        headers := jsonb_build_object('Content-Type', 'application/json',
                                      'x-nestly-secret', (select secret from public.push_config where id = 1)),
        body := '{}'::jsonb)
    $job$);
  end if;
end $do$;

notify pgrst, 'reload schema';
