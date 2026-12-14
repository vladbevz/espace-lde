-- Lymar Espace — stage 2 schema.
-- One practitioner uses the app: access is limited to accounts listed in app_users (RLS),
-- so even if sign-ups were open, a stranger with an account would see nothing.
-- Reminders are computed in the app (lib/reminders.ts); only manual statuses and sent e-mails are stored.

create table public.app_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_users where user_id = (select auth.uid()));
$$;

revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

create table public.clients (
  id text primary key default gen_random_uuid()::text,
  first_name text not null default '',
  last_name text not null default '',
  email text,
  phone text,
  birth_date date,
  notes text not null default '',
  marketing_consent boolean not null default true,
  consent_date date,
  source text not null default 'manuel' check (source in ('planity', 'manuel')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.prestations (
  id text primary key,
  category text not null check (category in ('sourcils', 'levres', 'yeux', 'taches', 'trico', 'correctrice', 'areole', 'soins', 'consultation')),
  name text not null,
  duration_min integer not null default 60,
  price_min integer not null default 0,
  price_max integer,
  zone text,
  visit_type text not null check (visit_type in ('procedure', 'correction', 'entretien', 'soin', 'consultation')),
  includes_correction boolean not null default false,
  correction_delay_days integer,
  renewal_delay_days integer,
  needs_confirmation boolean not null default true,
  active boolean not null default true,
  sort_order integer not null default 0
);

create table public.visits (
  id text primary key default gen_random_uuid()::text,
  client_id text not null references public.clients (id) on delete cascade,
  prestation_id text not null references public.prestations (id),
  date date not null,
  type text not null check (type in ('procedure', 'correction', 'entretien', 'soin', 'consultation')),
  price numeric(10, 2) not null default 0 check (price >= 0),
  notes text not null default '',
  source text not null default 'manuel' check (source in ('planity', 'manuel')),
  created_at timestamptz not null default now()
);
create index visits_client_id_idx on public.visits (client_id);
create index visits_prestation_id_idx on public.visits (prestation_id);
create index visits_date_idx on public.visits (date);

create table public.email_templates (
  type text primary key check (type in ('merci_avis', 'correction_manquee', 'renouvellement', 'anniversaire')),
  subject text not null,
  body text not null,
  active boolean not null default true,
  auto_send boolean not null default true
);

create table public.settings (
  id integer primary key default 1 check (id = 1),
  google_review_url text not null default '',
  booking_url text not null default '',
  sender_name text not null default ''
);

-- Manual status per computed reminder id ("type:anchorId"), rule 7.
create table public.reminder_statuses (
  reminder_id text primary key,
  status text not null check (status in ('envoye', 'deja_reserve', 'contacte', 'ignore')),
  updated_at timestamptz not null default now()
);

create table public.email_logs (
  id text primary key default gen_random_uuid()::text,
  client_id text not null references public.clients (id) on delete cascade,
  reminder_id text not null,
  reminder_type text not null check (reminder_type in ('merci_avis', 'correction_manquee', 'renouvellement', 'anniversaire')),
  sent_at timestamptz not null default now(),
  subject text not null,
  status text not null check (status in ('envoye', 'erreur')),
  error text,
  provider_id text
);
create index email_logs_client_id_idx on public.email_logs (client_id);
-- A reminder is e-mailed at most once, even if the daily job runs twice.
create unique index email_logs_one_success_per_reminder on public.email_logs (reminder_id) where status = 'envoye';

-- Row level security: only staff (app_users) read and write. The daily e-mail job uses the secret key (bypasses RLS).
do $$
declare t text;
begin
  foreach t in array array['clients', 'prestations', 'visits', 'email_templates', 'settings', 'reminder_statuses', 'email_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "staff all" on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  end loop;
end $$;

alter table public.app_users enable row level security;
create policy "read own membership" on public.app_users for select to authenticated using (user_id = (select auth.uid()));
