# FairShift

The FairShift landing page in two design directions, with the design system behind each. FairShift is a payday check-in for hourly teams: it texts employees three questions each pay period and gives the owner one page of what to fix.

This is the marketing site, plus a clickable prototype of employer onboarding. The product itself is not built here.

## What is in this folder

| Folder | What it is | Local address |
| --- | --- | --- |
| `site/` | The landing page. Version 1 is at `/`, version 2 is at `/v2`, and version 2-A (v2 in daylight, with mixed trades) is at `/v2a`. | http://localhost:3910 |
| `design-systems/payday/` | The design system for version 1. | http://localhost:3930 |
| `design-systems/shift/` | The design system for version 2. | http://localhost:3920 |
| `design-systems/shift/app/app/` | The employer onboarding prototype, built from the Shift components. | http://localhost:3920/app |
| `scripts/build-ds.mjs` | Builds both design systems into `site/public/ds`. | |

**Version 1** is product-led: warm paper, serif headlines, pill buttons, flat white cards, with product shots and photographs side by side.

**Version 2** is cinematic: black and white with one blue, sans headlines in two tones, squared buttons, photographs first.

## Run it

Needs Node.js 20.9 or later.

```bash
npm run install:all
npm run dev
```

Then open http://localhost:3910 for version 1 and http://localhost:3910/v2 for version 2.

The "Design system" link in the bottom-right corner of each version opens a built copy of its design system, served by the site from `site/public/ds`. You do not need a second server for that link to work.

To work on a design system itself, run it on its own:

```bash
npm run dev:ds:v1   # Payday, port 3930
npm run dev:ds:v2   # Shift, port 3920
```

After changing a design system, rebuild the copies the site serves:

```bash
npm run build:ds
```

## The onboarding prototype

A clickable walkthrough of how a new employer sets up FairShift. It is a prototype: no backend, no sign-in, sample data only. It lives inside the Shift design system so it uses the real themed components.

```bash
npm run dev:ds:v2
```

Then open http://localhost:3920/app.

| Screen | Address | What it shows |
| --- | --- | --- |
| Dashboard, first visit | `/app` | An empty state that points to the two setup steps. |
| Business profile | `/app/setup/business` | Name, industry, locations, payday schedule, next payday, and who hears about concerns. |
| Add workers | `/app/setup/workers` | Upload a CSV (match columns, preview rows) or add one person by hand, ending on a searchable roster. |
| Review and turn on | `/app/setup/review` | A summary and the payday text in English and Spanish. |
| Dashboard, set up | `/app` | The latest check-in, any open concern, past paydays and the record. |
| Team and access | `/app/team` | Who can open the dashboard, their roles, invitations, alerts and an access history. |
| Accept an invitation | `/app/join` | What an invitation link opens: set your name, agree to keep replies confidential, join. |
| Opt-in page (worker) | `/app/optin?w=<id>` | What the invite link to texts opens: who is asking, what is texted and when, who sees answers, a language choice, Yes or No thanks. |
| Check-in page (worker) | `/app/checkin?w=<id>` | What the link in a payday text opens: one question per screen, Skip, an optional "what happened?" with a voice note, and the done, already answered and expired states. |
| Staff console (internal) | `/app/admin` | FairShift's own team: health across all accounts, accounts, send health, opt-outs and staff roles. Counts only. |
| Privacy notice | `/app/privacy?for=worker` or `?for=owner` | One public page, a plain version for workers and a data handling version for businesses, with proposed retention limits. |

- **State** is kept in the browser's localStorage. "Start over" in the header clears it.
- **Sample data:** "Fill in sample details" and "Use the sample file" load a made-up farm, Lindero Verde Farms. The past paydays and the record are generated from the roster in `_lib/history.ts`.
- **Palette:** the prototype wears the version 2-A light palette, scoped to its own wrapper in `prototype.css`, so the design system page at `/` is unchanged.
- **Dashboard:** once the check-in is live, the dashboard has two tabs. **Needs you** lists open concerns by payday, one open at a time, each as the text threads it came from (the original Spanish with the English under it) and a note field to mark it addressed. **All records** is a read-only event log: every check-in, reply, concern, routing and note as a dated, numbered row, with a side panel for the full entry. The record exports as CSV, and the manager routing rule is shown under it. The data is built in `_lib/ledger.ts`; the shared pieces are in `_components/record.tsx` and `_components/event-log.tsx`.
- **Roster, locations and businesses:** a third tab, **Roster**, manages the crew after setup (the same table and upload steps as setup step 2, from `_components/roster.tsx`). The business name in the header opens a menu to show all locations or just one (Needs you, the record and the roster narrow to it) and to edit the business profile. With more than one business, a rail of businesses runs down the left edge to switch between them; each keeps its own data (`_lib/org.ts`). "Add a business" (the + at the bottom of the rail, or the business menu) asks for a name and whether to copy the payday schedule and who hears about concerns, then opens that business in setup; it shows as "setting up" in the rail until it goes live, and can be removed until then. The dialog also offers a ready-made sample business.
- **Statements:** a fourth tab, **Statements**, lists the record the way a bank lists statements: one per pay period, newest first and grouped by year, each with its dates, payday, a one-line summary, a status (closed, open concerns, or the current period in progress) and PDF and CSV downloads. A **Full record** packet covers any run of paydays. Each opens as a document first: business, locations covered, period, statement number, a summary, the questions asked in both languages, every concern with who raised it, their words and a translation, routing, the fix and who made it, the full numbered log, and consent. The PDF is made in the browser with jsPDF (pinned, text you can select, a footer on every page with page X of Y and a SHA-256 fingerprint of the entries, the same in English and Spanish); the CSV has one row per event with ISO timestamps, saved as UTF-8 with a BOM for Excel. Both follow the location chosen in the business menu and the interface language, and every download adds an "Exported" entry to the record. The data is built in `_lib/statement.ts`, the PDF in `_lib/pdf.ts`, the tab in `_components/statements.tsx`. Consent dates fill in from a `consentLog` on the state once worker consent is recorded; until then the section lists the roster as enrolled.
- **Team and access:** each business has a team of people who can open its dashboard (workers never have accounts). "Team and access" in the business menu lists them with four roles: **Owner** (everything; only owners add or remove owners or transfer ownership, and the last owner can't be removed or demoted), **Admin** (everything else), **Location manager** (concerns and a read-only roster for chosen locations; can mark those concerns addressed) and **Viewer** (reads and exports the record, changes nothing; for HR, payroll or labour relations). Invite by email or text, in English or Spanish, with a preview of both; invitations last 7 days and can be resent or cancelled. Each person picks concern alerts (text, email, all or some locations) and the payday summary, and the routing note says who gets what at each location. Whatever the role, nobody sees a concern that names them, or their own replies when they are also on the worker roster; a concern that names a manager reaches no location manager. Removed people stay on the record, marked "no longer on the team". The contact on the business profile is the first owner, and older saved states load with that person as the only owner. The prototype-only "Viewing as" list in the business menu (and accepting an invitation) shows the dashboard as each person sees it. The data and rules are in `_lib/team.ts` and `_lib/access.ts`; the screens are `_components/team-page.tsx`, `team-parts.tsx` and `join-page.tsx`. The sample farm comes with a team: an owner, an office admin, an HR viewer, a crew lead per location (both on the roster too), one invitation waiting, one expired, and a former crew lead.
- **Urgent alerts and reminders:** the rules are in `_lib/alerts.ts`. A concern is **urgent** when someone answers yes to the safety question ("Urgent: safety") or the respect question ("Urgent: harassment"), or when what they wrote has words about danger or injury, harassment or threats, or final or unpaid wages ("Urgent: final pay"), in English or Spanish. Urgent concerns carry a red chip and sort first in Needs you, and an urgent alert goes out within the hour, at any time of day, to the people with concern alerts for that location (by their own channel) and every owner, never to a manager the concern names. While a concern is open, **reminders** go out at 24, 48 and 72 hours, at a week, then monthly, and stop the moment it is marked addressed; a reminder due at night waits for 8 AM. They go to whoever got the concern and can mark it addressed (each person can turn reminders off in their alert settings); from 72 hours every owner is copied, and from a week every admin, whatever their settings. Texts name only the topic, place and age, never what anyone wrote; the email may show a short excerpt. Each open concern shows how long it has been open, the alert and reminders sent, the next one, and **Preview reminder** (text and email, English and Spanish, with "Mark it addressed" landing on the note field). The record, the statements and their CSV list every "Urgent alert sent" and "Reminder sent" with time and recipients. **Messages we send** on Team and access previews every one of them. The sample has an open concern at each age: a late reply a few hours old (the forklift, urgent), one from the latest payday, and one from the payday before.
- **Payday schedule:** weekly, every two weeks, twice a month, monthly, or **Custom**, where the owner picks the payday dates on a calendar.
- **Dark mode:** the moon button in the header (or the "d" key) switches to a dark palette, defined at the end of `prototype.css`.
- **Skip setup:** the first visit has a link that loads the sample farm and opens the dashboard.
- **One-page build:** building with `NEXT_PUBLIC_PROTOTYPE_SINGLE=1` keeps every screen on one page and switches between them with the URL hash. Use it for a copy that has to run as a single static file.

Every product screen follows `design-systems/shift/PRODUCT-RULES.md`, the rules distilled from design review (tabs instead of long pages, sticky tab bars, say less, soft warm surfaces, design-system menus, dark mode and phone width). Check new screens against it.

Where things are, under `design-systems/shift/app/app`:

- `page.tsx` and `setup/*/page.tsx`: the screens.
- `_components`: the shell (header, setup progress, pinned actions bar), the set-up dashboard and the add-a-person dialog.
- `_lib`: `store.ts` (state), `data.ts` (choices, validation, CSV reading, sample business), `history.ts` (sample paydays and concerns), `nav.tsx` (links and routing for both builds), `consent.ts` (consent history, who got which check-in, record entries), `worker-status.ts` (roster statuses, the answer page's questions), `messages.ts` (invite, YES, STOP, START and HELP texts).
- Worker-facing pages: `_components/worker-frame.tsx`, `consent-page.tsx`, `checkin-page.tsx`, `privacy-page.tsx`; the owner's side of consent is `_components/consent-ui.tsx`.

- **Worker consent:** nobody gets a check-in without saying yes. Turning check-ins on (or adding someone after) sends an invite by text, and by email when the person has one; replying YES or choosing Yes on the consent page counts. Each choice is kept with its time, how, language and wording version, append only (`_lib/consent.ts`, stored as `consentLog`). The roster shows a status per person (invited, opted in, active, not answering, number failed, opted out, declined) with a filter, and a side panel with their consent history, previews of everything they get, and the one action their status allows: send the invite again (up to 3 in all, a week apart) or fix a failed number. Opt-outs, HELP, failed numbers and removals are entries in the record. Removing someone after go-live moves them to Removed, where they can be restored; their past check-ins stay. The sample farm has one of each (`_lib/consent.ts`, by name). Worker pages are previews: they cover the dashboard and say so in a strip at the top, and also open from a person's panel and from the review step.
- **Payroll connection (Finch):** the other way in besides a spreadsheet, and the one offered first on setup step 2 and the Roster tab. "Connect payroll" opens a mock of Finch Connect (a neutral window labelled "Connect via Finch"): pick the provider from a searchable list, sign in on the provider's side (mocked, no password form), allow read-only access (what FairShift reads and what it never does), done. Then choose the pay groups to cover (each with its frequency and next pay date), match payroll's work locations to yours (auto-matched by name, fixable, or added as a new location), and check who comes in, in three tabs: new, already on the roster (linked by number or name, and payroll's details win) and not imported (salaried, 1099 contractors, no longer employed, no mobile number; a number typed in brings someone in). Only hourly W-2 employees with a mobile number come in. Imported people follow the same statuses and consent invites as uploaded ones. After that the Roster tab shows "Connected to Gusto via Finch · Last synced … · Syncs daily" with Sync now, and See changes and Disconnect in its menu (owners and admins only; everyone else sees the status). The first Sync now after connecting brings one scripted change of each kind: a new hire (invited), a leaver (moved to Removed) and a changed number (a fresh invite). Setup step 1 has "Get pay dates from payroll", which fills the schedule and next payday from the chosen pay groups and replaces a custom schedule. Connect, each sync with changes and disconnect are entries in the record. The made-up payroll data and the rules are in `_lib/payroll.ts`, the screens in `_components/payroll-connect.tsx`. The sample farm stays on its CSV roster; connect payroll on it to see the connected state.
- **Privacy and retention:** the numbers on the privacy page are a proposal for counsel to review, not a policy.
- **Staff console (internal):** `/app/admin`, reached from "FairShift staff console (prototype)" in the page footer, is FairShift's own super admin (PRD R11), not a customer view: its own header with an amber "Internal" band. Tabs: **Overview** (health for each account's latest payday against the PRD targets: delivered within 2 hours 99%, response 60%+, opt-outs under 5% a quarter, reports opened 70%+, concerns closed within a pay period 80%+, with 8-week trends and a needs-attention list), **Accounts** (search, status filter, sortable columns; each account opens with its own tabs: Sends, Concerns, Profile and team, Audit trail), **Send health** (today's run by stage, failures by reason, runs behind the 2-hour target), **Opt-outs** (by week and by account, flagged above 5%) and **Staff roles**. Staff see counts only: no answers, concern words or names of who raised a concern exist in the console's data. Support can resend a carrier-blocked batch and export a counts-only delivery CSV; admins can also pause and resume sends and ask an owner for access to one payday's answers (the owner decides; mocked here). Every action needs a reason and is logged append-only with the staff member and time. "Viewing as staff" in the header switches between sample staff. Sample accounts are in `_lib/admin-data.ts`; the owner prototype's business appears as Lindero Verde Farms' row with its real numbers once it is live. Screens: `_components/admin-console.tsx`, `admin-accounts.tsx`, `admin-parts.tsx`.

Not settled by the product brief, so assumed in the prototype: the time of day the check-in goes out, and the wording of every text in both languages, which still needs legal and native-speaker review.

To build the one-page copy for sharing (an artifact, or any static host), run `npm run build:share`. It writes `share/dashboard-versions`, which is not committed.

## The stack

**Site:** Next.js 16 (App Router), React 19, Tailwind CSS 4, Framer Motion, Lenis for smooth scrolling.

**Design systems:** Next.js 16, [shadcn/ui](https://ui.shadcn.com) on Base UI primitives (style `base-maia`), Tailwind CSS 4, Hugeicons. Each one has 63 components in `components/ui`, restyled from the `DESIGN.md` in its folder. The tokens live in `app/globals.css`. Add a component with `npx shadcn@latest add <name>` from inside the design system folder.

Where a project has an `AGENTS.md`, it points at the Next.js docs shipped in `node_modules/next/dist/docs`. This Next.js version differs from older ones, so read those before changing framework code.

## Where things are in the site

- `site/src/lib/content.ts`: all the copy for versions 1 and 2.
- `site/src/lib/content-v2a-es.ts`: version 2-A in Spanish. The EN/ES toggle switches the whole page (`site/src/lib/lang.ts` holds the choice). It is a first translation and needs a native speaker's review.
- `site/src/lib/content-v2a.ts`: version 2-A's own copy, written to the voice and messaging guide. The v2 sections read their words through `useCopy()` in `site/src/components/v2/variant.tsx`, so version 2 keeps the copy in `content.ts`.
- `site/src/app/globals.css`: version 1 tokens and styles first, then version 2 styles scoped under `.v2`.
- `site/src/app/(v1)` and `site/src/components/*.tsx`: version 1.
- `site/src/app/(v2)` and `site/src/components/v2`: version 2.
- `site/src/lib/motion.ts`: the shared easing curve and `useStill()`, the reduced-motion hook every animation checks.

## Settings

All optional. Set them in `site/.env.local` or on the host.

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_DS_URL_V1` | Where version 1's "Design system" link goes. Default `/ds/v1/index.html`. |
| `NEXT_PUBLIC_DS_URL` | Where version 2's "Design system" link goes. Default `/ds/v2/index.html`. |
| `NEXT_PUBLIC_HIDE_RIBBON=1` | Hides the demo ribbon. |
| `NEXT_PUBLIC_PHOTO_BASE` | Loads photographs from this path as `<id>.jpg` instead of from Unsplash. |

In a design system, `NEXT_PUBLIC_SITE_URL` sets where "View the site" goes.

## Deploying

Deploy `site/` as a Next.js app. Run `npm run build:ds` first if a design system changed, and commit `site/public/ds`.

## Before this goes live

- The "Book a demo" links point at `#demo` and the contact address is `hello@fairshift.example`. Both are placeholders.
- The name FairShift is a working name.
- Prices and plan names are a proposal.
- Legal statements (PAGA figures, the retaliation window, premium pay) need review by counsel. Sources are named beside each figure.
- The EN/ES toggle changes the page language tag only. Spanish copy has not been written, and the sample messages in other languages need a native review.
- Photographs are loaded from Unsplash by id as stand-ins. Replace them with licensed or commissioned photographs.
- All names, businesses and report data shown in product shots are invented samples.
