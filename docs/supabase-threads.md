# Supabase: auth and listing discussions

## Auth
Email + password auth uses Supabase Auth through `@supabase/ssr` (`src/adapters/supabase.ts`).
`src/proxy.ts` refreshes the session cookie on every request; server components and actions read it
with `requestAuth()`. Pages: `/signup`, `/login`, `/verify`, `/reset-password`; log out is in the header.

Dashboard settings the team needs (Authentication → URL Configuration):
- Site URL: the production Vercel URL.
- Redirect URLs: `http://localhost:3000/**` and `https://<vercel-domain>/**` (confirmation and reset links use `/auth/callback`, which exchanges the code for a session).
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

## Saved analyses and preferences

Apply `supabase/migrations/20261113045000_saved_analyses.sql` followed by
`supabase/migrations/20261204090000_product_flows.sql` to add the tables used by this app.
These migrations do not change the legacy `reports` tables. Account writes now report errors;
there is no server-memory success fallback. Students can separately choose to save reports on
their device. See [product setup](product-setup.md) for rollout and verification steps.
