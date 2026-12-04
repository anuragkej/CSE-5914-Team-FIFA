-- Tenant threads: conversations attached to a building.
--
-- A building is keyed by its normalized street address (see listingRef in src/domain/threads.ts).
-- Table names are prefixed with building_ so they sit beside the live project's existing listings, threads
-- and replies tables without touching them.
-- Authors are anonymous to everyone, including other signed-in students. The base tables never expose
-- author_id to anon or authenticated; reads go through the *_feed views, which replace author_id with a
-- `mine` boolean computed against the caller's JWT.

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  address_key text not null unique,
  display_address text not null,
  parcel_id text,
  created_at timestamptz not null default now(),
  constraint buildings_address_key_length check (char_length(address_key) between 3 and 200),
  constraint buildings_display_address_length check (char_length(display_address) between 1 and 200)
);

create table public.building_threads (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint building_threads_title_length check (char_length(btrim(title)) between 1 and 120),
  constraint building_threads_body_length check (char_length(btrim(body)) between 1 and 4000)
);

create table public.building_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.building_threads (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint building_replies_body_length check (char_length(btrim(body)) between 1 and 4000)
);

create index building_threads_building_created_idx on public.building_threads (building_id, created_at desc);
create index building_threads_author_created_idx on public.building_threads (author_id, created_at desc);
create index building_replies_thread_created_idx on public.building_replies (thread_id, created_at);
create index building_replies_author_created_idx on public.building_replies (author_id, created_at desc);

-- Privileges. Column-level grants keep author_id unreadable on the base tables.

revoke all on table public.buildings, public.building_threads, public.building_replies from public, anon, authenticated;

grant select on table public.buildings to anon, authenticated;
grant insert (address_key, display_address) on table public.buildings to authenticated;

-- id is readable so DELETE ... WHERE id = $1 RETURNING id works; nothing private is in it.
grant select (id) on table public.building_threads to authenticated;
grant insert (building_id, author_id, title, body) on table public.building_threads to authenticated;
grant delete on table public.building_threads to authenticated;

grant select (id) on table public.building_replies to authenticated;
grant insert (thread_id, author_id, body) on table public.building_replies to authenticated;
grant delete on table public.building_replies to authenticated;

grant all on table public.buildings, public.building_threads, public.building_replies to service_role;

-- Row level security.

alter table public.buildings enable row level security;
alter table public.building_threads enable row level security;
alter table public.building_replies enable row level security;

create policy "Anyone reads buildings"
  on public.buildings for select to anon, authenticated
  using (true);

create policy "Students add buildings"
  on public.buildings for insert to authenticated
  with check (true);

-- DELETE needs the target row to be visible. Only the id column is granted, so this exposes ids only.
create policy "Students see thread ids"
  on public.building_threads for select to authenticated
  using (true);

create policy "Students post as themselves"
  on public.building_threads for insert to authenticated
  with check ((select auth.uid()) = author_id);

create policy "Students delete their own threads"
  on public.building_threads for delete to authenticated
  using ((select auth.uid()) = author_id);

create policy "Students see reply ids"
  on public.building_replies for select to authenticated
  using (true);

create policy "Students reply as themselves"
  on public.building_replies for insert to authenticated
  with check ((select auth.uid()) = author_id);

create policy "Students delete their own replies"
  on public.building_replies for delete to authenticated
  using ((select auth.uid()) = author_id);

-- Public read surface. These views run with the owner's rights (security_invoker = false) on purpose:
-- the base tables are not readable by anon, and the view is what decides which columns leave the database.

create view public.building_thread_feed
  with (security_invoker = false)
  as
  select t.id, t.building_id, t.title, t.body, t.created_at,
         coalesce(t.author_id = auth.uid(), false) as mine
  from public.building_threads t;

create view public.building_reply_feed
  with (security_invoker = false)
  as
  select r.id, r.thread_id, r.body, r.created_at,
         coalesce(r.author_id = auth.uid(), false) as mine
  from public.building_replies r;

revoke all on table public.building_thread_feed, public.building_reply_feed from public, anon, authenticated;
grant select on table public.building_thread_feed, public.building_reply_feed to anon, authenticated, service_role;

-- Rate limits, enforced in the database so they also hold against direct PostgREST calls with the anon key.
-- PostgREST maps SQLSTATE PT429 to HTTP 429; the adapter reads the code.

create function public.limit_building_threads() returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
begin
  if (select count(*) from public.building_threads
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

create function public.limit_building_replies() returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
begin
  if (select count(*) from public.building_replies
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_building_threads(), public.limit_building_replies() from public, anon, authenticated;

create trigger building_threads_rate_limit
  before insert on public.building_threads
  for each row execute function public.limit_building_threads();

create trigger building_replies_rate_limit
  before insert on public.building_replies
  for each row execute function public.limit_building_replies();
