# Supabase: auth and listing discussions

## Auth
Email + password auth uses Supabase Auth through `@supabase/ssr` (`src/adapters/supabase.ts`).
`src/proxy.ts` refreshes the session cookie on every request; server components and actions read it
with `requestAuth()`. Pages: `/signup`, `/login`, `/verify`, `/reset-password`; log out is in the header.

Dashboard settings the team needs (Authentication → URL Configuration):
- Site URL: the production Vercel URL.
- Redirect URLs: `http://localhost:3000/**` and `https://<vercel-domain>/**` (confirmation links go to `/login`, reset links to `/reset-password`).
- Email confirmation is on by default; the built-in mailer is heavily rate limited, so add custom SMTP for real use or turn confirmation off for class demos.

## Tenant threads (per building)
Threads live on the analysis pages (`/analysis/threads`, a teaser on Overview) and under the report on `/`.
A thread belongs to a building, keyed by the analyzed address normalized with `listingRef`
(`src/domain/threads.ts`), so every unit at one street address shares a conversation.

Schema: `supabase/migrations/20261202120000_building_threads.sql`. It adds `buildings`, `building_threads`
and `building_replies`, and leaves the live project's existing `listings`, `threads` and `replies` tables alone.

| object | anon | authenticated |
| --- | --- | --- |
| buildings | select | select; insert `address_key, display_address` |
| building_threads / building_replies | none on the base table | select `id` only; insert own; delete own |
| building_thread_feed / building_reply_feed (views) | select | select |

Authors are anonymous: `author_id` is never readable outside the database. The feed views return a `mine`
flag instead. A Postgres trigger limits each author to 10 threads and 30 replies per hour.

Until the migration is applied, the panel shows "Could not load threads". With no Supabase env, or with
`LEASELENS_DEV_AUTH=1`, threads are kept in server memory.

## saved_analyses vs reports
The repo's only migration (`20261113045000_saved_analyses.sql`) creates `saved_analyses`, which does not exist in the live project; the live project has `reports` and `report_*` tables instead, and `authenticated` has no insert grant on `reports`. The saved-analysis code already falls back to in-memory storage when the table is missing, so it keeps working. This change leaves both alone. The team should pick one: apply the existing `saved_analyses` migration (additive, does not touch `reports`), or port saving to `reports` and add an insert grant + policy for it.
