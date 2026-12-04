# Working product: setup and acceptance checks

This branch replaces the static journey with user-driven document upload, calculations,
persistent saved reports, comparisons, checklists, exports, preferences and rental discovery.
It must be reviewed and deployed before the existing production URL changes.

## Run locally

Use Node 22 or later. Copy `.env.example` to `.env.local`, fill the needed values,
then run `npm ci`, `npm run build`, and `npm start`. Development: `npm run dev`.
The install step copies the PDF.js worker into `public`; keep the postinstall script enabled.
PDF processing happens in the browser; the extracted text goes to the analysis server.
The original uploaded file is not stored in Supabase Storage.

## Connect existing services

1. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in local/Vercel
   environments. Do not use a service-role key in the browser.
2. Apply the migrations in timestamp order in the project's Supabase SQL editor or your
   team's normal Supabase migration workflow. The November migration adds `saved_analyses`;
   the December migration adds own-report deletion and `renter_preferences`. These are
   additive and do not modify the legacy `reports` tables. Review SQL before applying to production.
3. In Supabase Auth URL Configuration, allow `http://localhost:3000/**` and the exact
   deployment/preview domains. Email confirmation and password recovery use `/auth/callback`.
   Keep the standard PKCE confirmation template's confirmation URL. Recovery links need
   to open in the browser that requested them. Configure email delivery for real accounts.
4. Set the **server-only** `RENTCAST_API_KEY` for active campus-area rental listings,
   nearby rental comparisons, and county-derived owner records. Without it, discovery
   can still show real rows already in the Supabase `listings` table. This app does not
   populate that table or manufacture rental listings. Tenant discussions use the existing
   listings/threads/replies schema and RLS described in `supabase-threads.md`.
5. Optional `OPENAI_API_KEY` enables custom report questions. Common cost, deposit,
   clause, risk, market, and verdict questions use the actual report without an API key.
6. Deploy the branch to a Vercel preview, verify the checklist below with configured
   services, and obtain teammate reviews before merging. This branch does not enable
   auto-merge or alter repository protection settings.

## What is and is not implemented

- Real selectable-text PDF and text upload, file picker/drop zone, encrypted PDF password,
  input limits, editable extracted fields, server validation and actual calculations.
- Rules-based term extraction. It is **not** an AI document extractor. Review the numbers;
  unusual lease wording can be missed. Image-only scans require external OCR/searchable PDF.
- Original samples remain available through an explicitly labeled sample action. Their
  synthetic market/ownership fixtures are labeled in the report. Real inputs never use them.
- HUD comparisons use the bundled Columbus FY2026 baseline, not a live HUD API call.
  Live comparisons and ownership use RentCast when configured. Missing services and
  failed lookups are surfaced; unavailable ownership is not reported as an address search miss.
- Device saves are explicit, persistent browser storage. Account saves require authentication
  and the migrations. Failed account writes report failure; there is no in-memory save fallback.
  Device reports/preferences remain on that browser and are not cleared by account sign-out.
- Reports reopen and can be deleted, compared, downloaded as text/JSON, or printed to PDF.
  Decision checklist selections persist on the device per report.
- Preferences save locally and synchronize with the signed-in account when available.
  Recommendations filter actual provider/database listings by budget, bedrooms and OSU
  straight-line distance, then sort by rent and distance. Required amenities are matched
  only when known true; unknown amenities do not qualify. Listings currently do not include
  verified amenity information, so amenity requirements may produce no matches.
- Listing details expand; analysis uses the selected listing. Community discussion links
  appear only for database listings with a corresponding discussion ID.
- Login/signup/sign-out use Supabase; password recovery now exchanges the callback code
  and updates the password. These flows require real Supabase configuration and email delivery.

## Acceptance checklist

Automated: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`,
`npx playwright install chromium`, `npm run test:e2e`. Browser tests use a production build.
Tests mocking the listing provider do not verify the external service itself.
GitHub Actions repeats these checks in Linux and retains failed browser traces.

On the configured preview, also verify:

- Upload your own PDF; correct rent/deposit/months; analyze; confirm total and data sources.
- Upload an invalid PDF/file, a scanned PDF and an oversized file; observe helpful errors.
- Save on device; refresh; reopen; compare two of your own reports; download both formats;
  print; check a question and refresh; delete a disposable test report.
- Register two test accounts, confirm email, log in/out, reset a password through email.
  Account A saves/deletes reports and preferences; B must not see/modify A's records.
  Check the database as well as the success message. An expired email link should fail clearly.
- Configure RentCast and confirm current listings load, refresh and show sources;
  adjust preferences; verify recommendations reflect them; analyze a real listing.
- Post a test thread and reply while signed in; confirm they persist and other accounts
  cannot delete them. Missing database tables or grants must show errors.

Live account isolation, email delivery, RentCast availability, and the deployed preview
must be checked with the team's credentials. Local builds cannot establish those facts.

## Household and personal budgets

Lease values, risk checks, market comparisons and saved-report rankings use the entire
household. On the review screen, confirm 1–20 contributors and your position in the split.
Equal splits allocate every cent; remainder pennies go to the last people. Custom amounts
must reconcile to base rent. Shared monthly charges, deposits and other included fees remain
split equally in custom mode; these assumptions are displayed. Splitting costs is a budgeting
estimate and does not establish a roommate agreement or permitted occupancy.

Reports retain sharing settings in their existing JSON storage, support editing a split and
saving a new report version, and include household/personal amounts in exports. Existing
reports without sharing settings remain readable with a default of one contributor. Household
costs are recalculated from their stored terms when reopened. No additional database migration
is needed for this feature.

Housing preferences now distinguish a household rent budget from a per-person rent budget.
Per-person discovery multiplies the budget by the confirmed group size and shows the equal
advertised-rent estimate for one person. Fees are additional; availability does not confirm
occupancy permission. The selected group size follows a listing into the lease review.

## Live data credentials and failure states

Set **server-only** `RENTCAST_API_KEY` and optional `OPENAI_API_KEY` as secret environment
variables in both Vercel Production and Preview. A deployment must be rebuilt to receive
changed settings. Do not prefix these keys with `NEXT_PUBLIC_`, add them to Git, or paste
values into PRs. RentCast requires an active API plan (including its free API plan); a valid
key by itself is insufficient. The account owner must activate the plan in RentCast.

Owner lookup distinguishes: not configured, provider credentials rejected, inactive API plan,
access denied, quota reached, temporary service failure, no matching property, a found
property with missing owner information, and an owner-name comparison. Provider error bodies
and credentials are never copied into user-facing errors. A missing owner field preserves the
property record and does not imply a bad address or an owner mismatch. No additional database
migration is needed for the nullable owner field in saved report JSON.

**Analysis is not AI extraction.** PDF.js reads selectable text; `RuleBasedExtractor` parses
terms; deterministic rules calculate costs and flags. OpenAI is optional for custom report
chat and a short explanation of the deterministic saved-lease comparison. Listing discovery
uses preferences and provider data. An OpenAI key does not enable AI lease parsing or verify
ownership.
