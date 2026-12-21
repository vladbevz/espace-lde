@AGENTS.md

# Lymar Espace — project context

Private back-office (mini-CRM) for Anastasiia Lymar, permanent make-up artist (Lymar Dermo Esthetic,
Saint-Georges-de-Didonne). Deployed at `espace.lymardermoesthetic.fr`; the public site is the separate repo
`vladbevz/lymar`. Goal: log visits (entered by her in the app; existing ~700 clients and her paper visit history are loaded
straight into the database in stage 2) and let the app compute
who needs a reminder (missed correction, renewal, thank-you + review, birthday), later sending e-mails.

**Current stage: 2 — Supabase (data + auth) and Resend (e-mails), daily Vercel cron.** See README "Етап 2" for env vars.
`lib/data/index.ts` uses `supabaseRepository` when the Supabase env is set, else the localStorage `mockRepository`
(local dev only). Login = Supabase Auth e-mail + password; access only for users listed in `app_users` (RLS via
`private.is_staff()`). No SMS. There is **no import and no "erase everything" in the UI** (her decision): existing
data goes directly into the database by script.
- Schema changes: a new file in `supabase/migrations/` (applied to project `lymar-espace`); keep `supabase-mapping.ts`
  and its test in step. Destructive SQL needs the user's explicit OK.
- `SUPABASE_SECRET_KEY` / `lib/supabase/admin.ts` only in server code (cron, unsubscribe), never in a client component.
- **E-mail safety**: `EMAIL_MODE` off | test | live. In `test` only `demo-` clients are considered and every mail goes
  to `EMAIL_TEST_TO`. Never switch to `live` or send to a real client address without the user asking.
  Every mail keeps the unsubscribe link + `List-Unsubscribe` header; never change `UNSUBSCRIBE_SECRET`.

## Commands

`npm run dev` · `npm test` (vitest) · `npm run lint` · `npm run build` — all must pass before finishing.

## Architecture rules

- **All data access goes through `repository` from `@/lib/data`** (interface in `lib/data/repository.ts`).
  Never import `demo-store` or `mock-repository` from components. Reads in components use
  `useRepoQuery((r) => r.listX(), deps)` from `hooks/use-repository.ts`; mutations call `repository.x()` directly
  (hooks refetch automatically through `subscribe`/`version`).
- Reminder logic lives in **pure functions** in `lib/reminders.ts` with `today` injected (ISO `yyyy-MM-dd`).
  Every rule change needs a vitest case in `lib/reminders.test.ts`. Reminders are computed, never stored;
  only manual statuses are stored (`reminderStatuses`, keyed by deterministic reminder id `type:anchorVisitId`).
- Dates are ISO strings everywhere (no `Date` in stored data). Use `useToday()` in components, never `new Date()`
  during render (Cache Components prerendering).
- Next 16 with `cacheComponents`: `usePathname`/`useParams`/`useSearchParams` must sit under `<Suspense>`;
  layouts must always render `{children}`. Middleware is `proxy.ts`.
- Pages: `app/(app)/<route>/page.tsx` is a thin server file (metadata) rendering a client view from `components/views/`.
- Product decisions agreed with the client are listed in README ("Узгоджені рішення"): all e-mails automatic,
  4 built-in reminder types + her own automatic e-mails (`personnalise`, `CustomTemplate`: service or zone,
  N days after a visit, only visits from the template's creation day, stale after 7 days), own text per procedure (zone) for
  correction_manquee and renouvellement only (`TemplateVariant`, else the general text; all e-mail texts live in Campagnes → E-mails automatiques), renewal sent once even when long overdue, imported clients opted in, 6-item menu
  (Accueil, Clientes, Rappels, Campagnes, Prestations, Paramètres). The app is a mailer + client database.
  Keep the app simple for a non-technical user: prefer fewer screens and sensible defaults over options.
  Reminder e-mails are automatic, so the UI never asks her to send them: reminders are grouped by `reminderGroup()` (à contacter /
  prochains / traités) with at most one action per row. Grids that hold long text need `grid-cols-[minmax(0,1fr)]`
  (or `min-w-0`) or they overflow at 375px.
  **No money anywhere in the UI** (her decision, 14/12/2026): no statistics page, no prices or totals, no price inputs.
  `Visit.price` and `Prestation.priceMin/Max` stay in the data only (usual price saved silently; retouche = 0).
  **Campagnes** (`components/views/campaigns.tsx`, `lib/campaigns.ts`, `lib/email/send-campaigns.ts`): the one place
  where she sends herself. Full-screen editor, one step per screen: Message → Pour qui ? (zone, last visit) → On envoie ?
  (preview, "M'envoyer un test", confirm). Recipients are fixed at launch; e-mails leave in Resend batches within the
  daily quota shared with reminders (`EMAIL_DAILY_LIMIT`, default 100), the rest each morning via the cron.
  Visits are fixed from the client card: tap → `EditVisitDialog` (`repository.updateVisit` keeps the id).
- Never bump `version` in `lib/data/demo-store.ts` (it wipes local dev data). Reminder rule changes need no
  migration (computed, in the browser and in the cron alike).
- **Never commit or bundle real client data** (Planity exports, backups, real names in tests or fixtures): anything in
  the code or `public/` is publicly downloadable. Tests use fictional names only. See `.gitignore`.
- Planity parsing (`lib/import/`, tested) is kept for the stage-2 migration script only; it is not wired to the UI.
- Test data: `lib/data/demo-data.ts` (fictional names, `example.com`, ARCEP fiction phones 06 39 98, ids `demo-`);
  add/remove from Paramètres. Removal must only touch `demo-` records. Kept in stage 2 for the e-mail test mode.

## Language

- **All UI text in French**, "vous" form, fr-FR formats: dates `07/12/2026` (`formatDate`), amounts `1 050 €`
  (`formatEuro`) — helpers in `lib/format.ts`.
- Code, identifiers and comments in English.

## Style (same brand as lymardermoesthetic.fr — B&W, editorial, minimal luxury)

- Tokens in `app/globals.css` (copied from the site). `--radius: 0` — square corners everywhere. Light theme only.
- **Readability first** (she found the old text hard to read): Inter (`--font-inter`, default sans) for all working
  text; `--text-xs` = 13px and `--text-sm` = 15px in the theme. Never smaller than `text-xs` (no `text-[10px]`), and
  no `text-zinc-400` for text. BauerBodoni (`font-heading` / `font-logo`) only for the logo, the monogram and large
  titles (`text-2xl`+, put the class explicitly); smaller headings are Inter `font-semibold`. Glacial Indifference
  (`font-glacial`) for tiny captions under the logo.
- Labels, nav, column headers: `label-caps` utility (= `text-xs font-medium uppercase tracking-wider text-zinc-600`).
- Thin borders `border-zinc-100/200`, at most `shadow-sm`. Accent blocks (KPIs, highlights): `bg-warm` (#F0E8D4).
- Buttons: `<Button>` default = black uppercase; `variant="outline"` = white with black border; `secondary` for
  quiet actions. Status badges: `<Tag tone=…>` — red overdue, amber this week, grey planned, green sent.
- Mobile first: she uses it on her phone between clients. Bottom nav with central "+ Visite". Adding a visit is a
  step-by-step wizard (`components/visits/new-visit-dialog.tsx`): one question per screen with big buttons —
  Pour qui ? (existante / nouvelle) → cliente → zone → prestation → vérifier (type, date as chips) → Enregistrer.
  Keep it one tap per step; shortcuts (pending free retouche, single-service zone, opened from a client card) skip steps.
  Check 375px and 1440px.
- No animations libraries (GSAP/framer-motion), no dark mode, no brand colour changes.
