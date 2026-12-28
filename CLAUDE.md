# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

<!-- The behavioral guidelines below are kept identical in AGENTS.md and GEMINI.md. Edit all three together. -->

---

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

Tradeoff: These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

Don't assume. Don't hide confusion. Surface tradeoffs.

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

Minimum code that solves the problem. Nothing speculative.

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

Touch only what you must. Clean up only your own mess.

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

Define success criteria. Loop until verified.

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

# Repository Guidelines

## What this is

A bilingual (Thai / English) dormitory management system for a single real dormitory in Thailand:
**24 real rooms — 21 dorm rooms across 3 floors, rectangular building (7 rooms in a single row per
floor) — plus 3 standalone houses (H101-H103, no floor of their own, shown on the floor 1 view), 2
access cards per room/house.** The primary user is the dormitory owner/admin. Deploys to Vercel
free tier against Supabase free tier PostgreSQL.

The main navigation entry point is an **interactive SVG floor plan**, not a room list.

## Toolchain on this machine

Node is a winget portable install and **is not on the default PATH**. Every `PowerShell` tool call
starts a fresh shell, so prefix it each time:

```powershell
$env:PATH = "D:\Users\boitsaret\AppData\Local\Microsoft\WinGet\Packages\OpenJS.NodeJS.LTS_Microsoft.Winget.Source_8wekyb3d8bbwe\node-v24.19.0-win-x64;$env:PATH"
```

PowerShell here is **Windows PowerShell 5.1** — no `&&`, no ternary, no `??`.

## Commands

`npm run seed` applies `supabase/seed.sql` via the service role and needs `.env.local`. The rest of
the scripts (`dev`, `build`, `lint`, `typecheck`, `format`, `test`, …) are the standard ones in
`package.json`.

Run a single test file or a single test:

```powershell
npx vitest run src/lib/billing/calc.test.ts
npx vitest run -t "excludes test rooms from occupancy"
```

## Database workflow

Migrations are plain SQL in `supabase/migrations/`, applied **in filename order**. There is no
Supabase CLI dependency — paste them into the Supabase SQL editor, or run `npm run db:push` which
executes them in order over the service-role connection.

Migrations are append-only. To change schema, add a new numbered file; never edit an applied one.

After any schema change, regenerate types:

```powershell
npx supabase gen types typescript --project-id <ref> > src/types/database.ts
```

`src/types/database.ts` is currently hand-maintained, and two things about it
will waste an hour if you don't know them. postgrest-js requires every
`Row`/`Insert`/`Update` to satisfy `Record<string, unknown>`:

- Use **`type`, not `interface`**, for row shapes. Interfaces get no implicit
  index signature, so they fail the constraint.
- Never use `never` for an append-only table's `Update`. Use the `NoWrites`
  helper instead.

Break either rule and the `GenericSchema` constraint fails silently — every
query degrades to `never` and you get dozens of unrelated-looking errors like
`Property 'id' does not exist on type 'never'`.

## Architecture

Next.js App Router talking directly to Supabase. No Prisma, no separate backend service.

```
src/app/[locale]/*        Server Components by default; pages fetch via lib/supabase/server
src/app/[locale]/(app)/   authenticated pages, wrapped in AppShell
src/lib/supabase/         client (browser) | server (RSC/actions) | admin (service role, server-only)
src/lib/billing/          money + invoice math — pure functions, unit tested
src/lib/reporting/        the ONLY place dashboards/reports read from
src/lib/rooms/            operational room queries; CAN return T01 when asked
src/config/floor-layout/  static SVG geometry (JSON) — no business data
src/proxy.ts              locale routing + Supabase session refresh
```

There is **no `src/app/layout.tsx`**. `src/app/[locale]/layout.tsx` is the root
layout and owns `<html>`/`<body>`; adding a layout above it breaks the locale
segment.

Request middleware lives in `src/proxy.ts` exporting `proxy()`. Next.js 16
renamed the `middleware.ts` convention and warns on the old name.

Three Supabase clients, and the distinction matters:

- `lib/supabase/client.ts` — browser, anon key, subject to RLS.
- `lib/supabase/server.ts` — RSC / Server Actions / Route Handlers, anon key + user cookie session, subject to RLS. **Default choice.**
- `lib/supabase/admin.ts` — service role, bypasses RLS. Imports `server-only`. Use for seeding and
  system jobs only. Never import from a Client Component.

## Non-obvious rules

These are the ones that will bite you. They are load-bearing.

### 1. Test data must never reach production reporting

The database holds **25 rooms**: 24 real (21 dorm rooms + 3 houses) + one mock room `T01`. Every
reporting number the owner sees must come from the 24.

- Every operational table carries `is_test boolean not null default false`.
- A DB trigger forces a child row's `is_test` to match its parent room, so it cannot drift.
- `T01` lives on **floor 0**. A CHECK constraint pins real rooms to floors 1–3 and test rooms to
  floor 0, so `T01` can never appear on a production floor plan.
- Reporting reads go through the `report_*` SQL views, which hard-filter `is_test = false`. Do not
  add a dashboard or report query against a base table — add it to a `report_*` view.
- `src/lib/reporting/` is the only module allowed to query reporting data. It has no code path that
  can include test rows.

There is a regression test for this (`src/lib/reporting/exclusion.test.ts`). If you touch schema,
seeds, or reporting, it must still pass. This is the single most important invariant in the codebase.

### 2. One tenant per room, occupants are a count

A room may house several people, but the system registers exactly **one** person, who is both main
tenant and contact person. Additional occupants are stored only as `contracts.occupant_count`
(which _includes_ the main tenant, so `occupant_count = 3` means the tenant plus two others).

Do not add `roommates`, `lease_tenants`, or `secondary_tenants` tables. Do not store personal data
for additional occupants.

### 3. Access cards belong to rooms, not people

Exactly two per room, named `<room>-A` and `<room>-B` (e.g. `201-A`, `201-B`). A trigger rejects a
third card for a room. Cards are never assigned to an individual. Every status change writes an
`access_card_events` row — mutate cards through `lib/access-cards/`, not raw updates, or you lose
the audit trail.

### 4. Financial math is server-side, always

Never let the browser decide a total.

- `meter_readings.usage` and `.amount` are **generated columns** (`current - previous`, `usage * rate`).
- `invoice_items.amount` is a generated column (`quantity * unit_price`).
- `invoices.subtotal` / `.total` are recomputed by a trigger from the items.
- A trigger blocks payments exceeding the invoice total and derives `paid` / `partially_paid`.

Client-side numbers are display only. `src/lib/billing/calc.ts` mirrors the SQL for previews and is
unit tested against it — if you change one, change both.

All money is `numeric(12,2)` in PG and handled as integer satang (`number` of 1/100 THB) in
`lib/billing/money.ts`. Do not do `+`/`*` on float baht.

### 5. Dates: Bangkok, not the server's timezone

Vercel runs UTC; users are UTC+7. A naive `new Date()` puts late-evening Bangkok actions on the
previous day and can bill the wrong month.

- Use `bangkokToday()` / `billingMonthOf()` from `src/lib/utils/date.ts`. Never bare `new Date()`
  for a business date.
- Contract dates and `billing_month` are PG `date` (calendar dates, no timezone). `billing_month`
  is always the **first day** of the month; a constraint enforces it.

### 6. Status values are language-neutral

DB enums stay English snake_case (`occupied`, `overdue`, `partially_paid`). Translate at the UI
layer only, via `next-intl`. Never store a Thai string as a status, and never key logic off a
translated label.

### 7. No hardcoded user-facing strings

Every visible string goes through `next-intl` (`src/messages/{th,en}.json`). Thai is the default
locale. Status colors are never the only signal — pair them with an icon and a text label.

### 8. Test Mode reuses real components

`/test` drives room `T01` through the _same_ components as real rooms (`RoomDetailPanel`,
`InvoiceView`, …). If you find yourself writing a mock-only variant of a component, that is a bug —
parameterize the real one instead. Scenarios live in `src/config/test-scenarios/`.

### 9. Rates and fees live in `segment_settings`, not `settings`

Since migration 0025 every setting except `currency` and `dormitory` has one value per property
segment, and **both are always required — there is no shared fallback**.

- `settings.value` is **frozen** for those keys. A trigger raises on any attempt to change it, so
  `update settings set value = …` fails rather than silently doing nothing. Write
  `segment_settings (key, segment, value)` instead.
- Reading a rate needs to know the segment. Use `getSegmentSettings(segment)` /
  `getSettingsBySegment()` from `lib/settings/queries`, and derive a room's segment with
  `propertySegment(room.room_type)`.
- The three SQL lookups take a segment: `payment_grace_days(property_segment)`,
  `default_monthly_rent(property_segment)`, `default_deposit(property_segment)`. The no-argument
  forms still exist but **raise** — they are stubs kept only so a missed caller fails loudly instead
  of billing the wrong segment's price. If you add a caller, pass the segment.
- A missing `(key, segment)` row raises too. That is deliberate: quietly billing 0 THB is worse
  than failing. Both rows are kept present by the backfill, the auto-seed trigger on `settings`,
  and the absence of any delete grant or policy on `segment_settings`.

`SEGMENT_SETTING_KEYS` in `lib/settings/segment-keys.ts` mirrors `settings.is_segment_scoped`;
`segment-keys.test.ts` fails if it drifts from the zod schema, the form, or the migration.

## Design system

The visual system is **Joe UI v1.1**, the owner's own design system. Its reference is
`Joe_UI_Final_Review_v1.1.0.html`, kept outside the repo. Its tokens are implemented as Tailwind v4 `@theme`
tokens in `src/app/globals.css`. `design/questui-DESIGN.md` is superseded: do not take colours or
fonts from it.

- **Themes.** Light and dark. Light values live in `@theme`; the dark theme overrides the same
  variables under `:root[data-theme='dark']`. Change a colour in both places. `data-theme` is
  always the resolved theme. `lib/appearance` stores the choice (system / light / dark), and its
  page-load script applies it before paint.
- **Surfaces.** Solid by default. With Liquid Glass (`data-surface='glass'`), elements with the
  `glass` class blur: the toolbar, sidebar, drawers and popovers. Content cards and forms stay
  opaque. Do not put `glass` on a card.
- **Fonts.** Inter (Latin and figures), Noto Sans Thai (Thai) and JetBrains Mono (`font-mono`, for
  codes and numbers). All three load via `next/font/google` in `src/app/[locale]/layout.tsx`.
  Weights 400–700 are loaded; add a weight there before using a new one. Reference fonts
  through the CSS variables, never by family name.

  The PDFs (contract, receipt) and the LINE bill image embed their own font, Sarabun, so
  changing the web font does not change them. The bill image repeats the light palette in
  `lib/line/bill-image.ts`; keep it in step.

- **Selection.** Joe UI marks what is selected with a soft fill (`bg-brand-blue-soft`) plus the
  champagne/bronze `selection` colour, either as a 3px inset line or as an edge. Only one number
  per screen gets the gold `text-hero` (the dashboard's collection figure).

Use the tokens, not ad-hoc values:

- Type: `text-display`, `text-h1`–`text-h4`, `text-body-lg`, `text-body`, `text-body-sm`,
  `text-caption`, `text-code`. Headings and UI labels also take `font-display`.
- Radius (Joe UI): `rounded-sm` (4px) · `rounded-md` (8px, controls) · `rounded-lg` (12px,
  cards and panels) · `rounded-xl` (16px, large overlays).
- Elevation: `shadow-sm` → `shadow-xl`, plus `shadow-glow` reserved for active/selected.
- Spacing: Joe UI's 4px base maps onto Tailwind's default scale (`1` = 4px, `2` = 8px, `4` = 16px).
- The type tokens are registered as font sizes in `lib/utils/cn.ts`. If you add one to `@theme`,
  add it there too. Otherwise tailwind-merge reads it as a text colour and silently drops the real
  colour class beside it (this once left every primary button with dark text on navy).

Controls come from the shared primitives — do not hand-roll a button or an input:

- `components/ui/Button.tsx` — `Button` (primary / secondary / ghost / destructive × sm / md / lg,
  heights 32 / 40 / 44px) and `buttonClasses()` for the few `<Link>`s styled as buttons.
  **`Button` defaults to `type="button"`**; pass `type="submit"` explicitly on a form's submit.
- `components/ui/Input.tsx` — `Input`, `Select`, and `FormField` (label + control + hint/error).
- `components/ui/Badge.tsx` — the status pill. There is no separate `Chip`; parameterize this one.

## Brand colors

`src/app/globals.css` is the single source of truth for palette values, in both themes. Use the
semantic tokens, never raw hex or `text-white`, so a re-theme stays a change to that one file.

**Token names are roles, not hues.** They predate Joe UI, so `brand-blue` is the navy
primary/accent ink and `brand-brown` is "occupied". Do not rename them to match.

**`brand-blue` and `brand-red` are inks, not fills.** In the dark theme they are light, for
text on navy. A filled control uses the pairs that carry their own on-colour:
`bg-action` + `text-on-action`, and `bg-danger` + `text-on-danger`.

| Token                       | Use                                                     |
| --------------------------- | ------------------------------------------------------- |
| `--brand-blue`              | primary/accent ink: links, icons, active marks          |
| `-blue-soft` / `-deep`      | selected fill (with `selection`), info chips; link text |
| `--action`, `--on-action`   | filled primary buttons                                  |
| `--danger`, `--on-danger`   | filled destructive buttons                              |
| `--selection`               | Joe UI's champagne/bronze selected line or edge         |
| `--hero` (+ `-title/-meta`) | the one gold hero figure per screen                     |
| `--brand-yellow`            | warning, payment due                                    |
| `--brand-green`             | positive, paid                                          |
| `--brand-red`               | danger, overdue; use `-deep` for text on a `-soft` fill |
| `--brand-brown`             | occupied (Joe UI's info hue)                            |
| `--brand-teal`              | sea accent: progress fills, the บ้านพัก segment         |

## Floor plan geometry

`src/config/floor-layout/floor-{1,2,3}.json` currently hold **provisional** geometry
(`"provisional": true`) — the real dormitory plan has not been supplied yet. Room numbers
101–107 / 201–207 / 301–307 are an assumption (7 per floor × 3 = 21). Houses H101-H103 have no
floor of their own and live in `floor-1.json` alongside rooms 101-107, so they only appear when
floor 1 is selected.

When the real plan arrives: edit only these JSON files, remapping `x/y/width/height/rotation` and
room numbers. No component change should be needed. Keep geometry out of the database — it is
static configuration, not business data.

The plan fits itself: `FloorPlanSvg` frames each floor with `contentViewBox()`, the bounding box of
the outline, decorations and rooms, so the JSON `viewBox` no longer controls what is shown. Rooms
are drawn inset from their boxes, so lay them out wall to wall in the JSON; the gap is visual.
Houses are grouped by their segment (`room_type`), not by position.

## Out of scope for v1

Accounting/GL, AI chatbot, smart meters, physical access-control hardware, bank APIs, automatic
reconciliation, inventory, CRM, mobile app, multi-property. Keep module boundaries clean enough
that these can be added later, but do not build seams for them now.
