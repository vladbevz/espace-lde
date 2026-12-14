-- Her own automatic e-mails: N days after a visit of a given service (or any service of a zone).
-- Reminders stay computed; only the template is stored. Reminder id: personnalise:<template id>:<visit id>.

create table public.custom_templates (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  zone text,
  prestation_id text references public.prestations (id) on delete cascade,
  delay_days integer not null default 1 check (delay_days between 0 and 365),
  subject text not null,
  body text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint custom_templates_target check ((zone is null) <> (prestation_id is null))
);
create index custom_templates_prestation_id_idx on public.custom_templates (prestation_id);

alter table public.custom_templates enable row level security;
create policy "staff all" on public.custom_templates for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- E-mail log accepts the new reminder type (constraint widened, no data changed)
alter table public.email_logs drop constraint email_logs_reminder_type_check;
alter table public.email_logs add constraint email_logs_reminder_type_check
  check (reminder_type in ('merci_avis', 'correction_manquee', 'renouvellement', 'anniversaire', 'personnalise'));
