-- Tenant threads: conversations attached to a building.
--
-- A listing is a building, keyed by its normalized street address (see src/domain/threads.ts listingKey).
-- Authors are anonymous to everyone, including other signed-in students. The base tables never expose
-- author_id to anon or authenticated; reads go through the *_feed views, which replace author_id with a
-- `mine` boolean computed against the caller's JWT.

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  address_key text not null unique,
  display_address text not null,
  parcel_id text,
  created_at timestamptz not null default now(),
  constraint listings_address_key_length check (char_length(address_key) between 3 and 200),
  constraint listings_display_address_length check (char_length(display_address) between 1 and 200)
);

create table public.threads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint threads_title_length check (char_length(btrim(title)) between 1 and 120),
  constraint threads_body_length check (char_length(btrim(body)) between 1 and 4000)
);

create table public.thread_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint thread_replies_body_length check (char_length(btrim(body)) between 1 and 4000)
);

create index threads_listing_created_idx on public.threads (listing_id, created_at desc);
create index threads_author_created_idx on public.threads (author_id, created_at desc);
create index thread_replies_thread_created_idx on public.thread_replies (thread_id, created_at);
create index thread_replies_author_created_idx on public.thread_replies (author_id, created_at desc);

-- Privileges. Column-level grants keep author_id unreadable on the base tables.

revoke all on table public.listings, public.threads, public.thread_replies from public, anon, authenticated;

grant select on table public.listings to anon, authenticated;
grant insert (address_key, display_address) on table public.listings to authenticated;

-- id is readable so DELETE ... WHERE id = $1 RETURNING id works; nothing private is in it.
grant select (id) on table public.threads to authenticated;
grant insert (listing_id, author_id, title, body) on table public.threads to authenticated;
grant delete on table public.threads to authenticated;

grant select (id) on table public.thread_replies to authenticated;
grant insert (thread_id, author_id, body) on table public.thread_replies to authenticated;
grant delete on table public.thread_replies to authenticated;

grant all on table public.listings, public.threads, public.thread_replies to service_role;

-- Row level security.

alter table public.listings enable row level security;
alter table public.threads enable row level security;
alter table public.thread_replies enable row level security;

create policy "Anyone reads listings"
  on public.listings for select to anon, authenticated
  using (true);

create policy "Students add listings"
  on public.listings for insert to authenticated
  with check (true);

-- DELETE needs the target row to be visible. Only the id column is granted, so this exposes ids only.
create policy "Students see thread ids"
  on public.threads for select to authenticated
  using (true);

create policy "Students post as themselves"
  on public.threads for insert to authenticated
  with check ((select auth.uid()) = author_id);

create policy "Students delete their own threads"
  on public.threads for delete to authenticated
  using ((select auth.uid()) = author_id);

create policy "Students see reply ids"
  on public.thread_replies for select to authenticated
  using (true);

create policy "Students reply as themselves"
  on public.thread_replies for insert to authenticated
  with check ((select auth.uid()) = author_id);

create policy "Students delete their own replies"
  on public.thread_replies for delete to authenticated
  using ((select auth.uid()) = author_id);

-- Public read surface. These views run with the owner's rights (security_invoker = false) on purpose:
-- the base tables are not readable by anon, and the view is what decides which columns leave the database.

create view public.thread_feed
  with (security_invoker = false)
  as
  select t.id, t.listing_id, t.title, t.body, t.created_at,
         coalesce(t.author_id = auth.uid(), false) as mine
  from public.threads t;

create view public.thread_reply_feed
  with (security_invoker = false)
  as
  select r.id, r.thread_id, r.body, r.created_at,
         coalesce(r.author_id = auth.uid(), false) as mine
  from public.thread_replies r;

revoke all on table public.thread_feed, public.thread_reply_feed from public, anon, authenticated;
grant select on table public.thread_feed, public.thread_reply_feed to anon, authenticated, service_role;

-- Rate limits, enforced in the database so they also hold against direct PostgREST calls with the anon key.
-- PostgREST maps SQLSTATE PT429 to HTTP 429; the adapter reads the code.

create function public.limit_thread_posts() returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
begin
  if (select count(*) from public.threads
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

create function public.limit_thread_replies() returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
begin
  if (select count(*) from public.thread_replies
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_thread_posts(), public.limit_thread_replies() from public, anon, authenticated;

create trigger threads_rate_limit
  before insert on public.threads
  for each row execute function public.limit_thread_posts();

create trigger thread_replies_rate_limit
  before insert on public.thread_replies
  for each row execute function public.limit_thread_replies();
