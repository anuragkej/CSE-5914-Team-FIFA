-- Apply the earlier saved_analyses migration before this one.
grant delete on public.saved_analyses to authenticated;
create policy "Students delete their own analyses" on public.saved_analyses
  for delete to authenticated using ((select auth.uid()) = user_id);

create table public.renter_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null check (jsonb_typeof(preferences) = 'object' and octet_length(preferences::text) < 4096),
  updated_at timestamptz not null default now()
);
alter table public.renter_preferences enable row level security;
revoke all on public.renter_preferences from public, anon;
grant select, insert, update, delete on public.renter_preferences to authenticated;
create policy "Students manage their preferences" on public.renter_preferences
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
