# Supabase: auth and listing discussions

## Auth
Email + password auth uses Supabase Auth through `@supabase/ssr` (`src/adapters/supabase.ts`).
`src/proxy.ts` refreshes the session cookie on every request; server components and actions read it
with `requestAuth()`. Pages: `/signup`, `/login`, `/verify`, `/reset-password`; log out is in the header.

Dashboard settings the team needs (Authentication → URL Configuration):
- Site URL: the production Vercel URL.
- Redirect URLs: `http://localhost:3000/**` and `https://<vercel-domain>/**` (confirmation and reset links use `/auth/callback`, which exchanges the code for a session).
- Email confirmation is on by default; the built-in mailer is heavily rate limited, so add custom SMTP for real use or turn confirmation off for class demos.

## Listing discussions
`/listings` lists rows from `public.listings`; `/listings/<listing_id>` shows threads and replies
(`src/adapters/supabaseThreads.ts`, `src/domain/threads.ts`). This uses the live schema as is, with no migration:

| table | anon | authenticated |
| --- | --- | --- |
| listings | select where `not is_demo` | same |
| threads | select | select; insert `listing_id, text` (author_id defaults to `auth.uid()`); delete own |
| replies | select | select; insert `thread_id, text`; delete own |

Text is capped at 1000 characters by a check constraint. `listings` is empty today, so the page shows an empty state until rows are loaded (with `is_demo = false`, otherwise RLS hides them).

## Saved analyses and preferences

Apply `supabase/migrations/20261113045000_saved_analyses.sql` followed by
`supabase/migrations/20261204090000_product_flows.sql` to add the tables used by this app.
These migrations do not change the legacy `reports` tables. Account writes now report errors;
there is no server-memory success fallback. Students can separately choose to save reports on
their device. See [product setup](product-setup.md) for rollout and verification steps.
