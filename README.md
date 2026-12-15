# HomestayPro

**Your Homestay Business, Simplified.** — an all-in-one homestay management app for Malaysian hosts: properties, bookings, calendar, guests, payments, finance, housekeeping, maintenance, reports and a business assistant, in English and Bahasa Melayu.

Built with Next.js (App Router), React, TypeScript, Tailwind CSS, Framer Motion, Recharts and Supabase (PostgreSQL + Auth). Deploys to Vercel.

## Quick start

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000 and choose **Explore the live demo**. No account or database is needed for the demo.

## Two ways to run

| | Demo account | Real accounts |
|---|---|---|
| Needs | nothing | a Supabase project |
| Data | sample data for *Azren Hospitality Group*, kept in this browser (IndexedDB) | your PostgreSQL database |
| Isolation | one browser, one demo | Row Level Security per business |
| Marked as | "Demo account" banner and "Demo data" tags on every page | — |

Demo data is generated relative to the day you first open the demo, so the dashboard looks current. **Settings → Security → Reset demo data** starts over.

## Connecting Supabase

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor (or `supabase db push`). It creates the tables, constraints, triggers, Row Level Security policies and the `media` storage bucket.
3. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Restart the app and sign up. The first sign-in creates a business with you as Owner.

Only the public URL and anon key are used. The service-role key is never needed by this app and must not be added to it.

**Inviting staff:** add the person under Settings → Staff with their e-mail address. When they sign up with that address and confirm it, they join your business with the role you chose.

## What the database enforces

These rules live in PostgreSQL, so they hold even if someone bypasses the interface:

- **Tenant isolation** — every table has RLS; a user only reaches rows of their own business. Cross-business references are refused by composite foreign keys.
- **No double bookings** — an exclusion constraint refuses overlapping confirmed, checked-in or checked-out stays for one property. Blocked dates are refused too. Pending enquiries may overlap.
- **Roles** — Owner, Admin, Manager and Cleaner each have their own policies. Cleaners only see their own cleaning tasks.
- **Payment verification** — only an Owner or Admin can mark a payment verified; editing a payment clears the verification.
- **Plans** — the property limit (1 / 3 / 10) is enforced by a trigger, and the plan column cannot be changed from the browser.

## Tests

```bash
npm test
```

Unit tests for booking conflicts, pricing, financial calculations and the assistant.

```bash
npm run test:db -- postgres://postgres:postgres@localhost:5432/postgres
```

Applies the migration to a scratch database (`homestaypro_test`) on any PostgreSQL 15+ server and runs 70 security and integrity checks.

```bash
npm run lint
```

```bash
npm run typecheck
```

## How the numbers are calculated

- **Revenue and profit (accounting)** — a stay's income is counted on its check-in date, for confirmed, checked-in and checked-out bookings. Deposits kept from cancelled bookings count as other income.
- **Cash flow** — money actually received and paid out, by payment date. The Finance page shows both and explains the difference.
- **Occupancy** — booked nights ÷ (active properties × nights − blocked nights).
- **Dates** — DD/MM/YYYY, Asia/Kuala_Lumpur. A stay covers its check-in night up to, but not including, the check-out date.

## What is not connected yet

These are deliberate, and the app says so on screen rather than pretending:

- **Online payments for subscriptions.** No payment gateway is connected, so no plan change is ever charged or reported as paid. `src/lib/billing/gateway.ts` describes the interface to implement (Billplz, toyyibPay, Stripe, …) and `src/app/api/billing/checkout/route.ts` is the endpoint; it answers `501 not_configured` today. In the demo you can preview each plan, clearly labelled as a preview.
- **Homa AI language model.** Homa answers with a built-in analytics engine (`src/lib/homa/engine.ts`) that calculates every figure from the account's own records, and it is labelled as such. `src/lib/homa/provider.ts` and `src/app/api/homa/route.ts` are the integration points for a language model; the rules there keep the model limited to the signed-in account's data and to figures the engine computed.
- **E-mail and WhatsApp notifications.** Preferences are saved; delivery is not wired to a provider.
- **Guest payments.** Payments are records you enter. They are shown as unverified until an Owner or Admin verifies them.

## Project layout

```
src/app/(app)/<module>/page.tsx     server entry for each module
src/app/(app)/<module>/screen.tsx   the interactive screen
src/components/ui                   design-system components
src/components/<module>             module-specific components
src/lib/calc                        pure booking and finance calculations
src/lib/data                        DataAdapter: demo (IndexedDB) and Supabase implementations
src/lib/permissions.ts              roles, permissions and plan features
src/store                           app state and business rules (actions.ts)
supabase/migrations                 database schema, RLS and triggers
supabase/tests                      database test suite
```

To add a module: add a route folder, an entry in `src/components/shell/nav.ts`, and (if it stores data) a table in the migration plus its type in `src/lib/types.ts`.

## Deploying to Vercel

Import the repository, add the two `NEXT_PUBLIC_SUPABASE_*` variables, and deploy. Without them the deployment runs in demo mode only.

## Media

Property photographs and the sign-in film in `public/images` and `public/media` were generated for this project with Higgsfield.
