-- Built-in reminder e-mails personalised per service: a text for a zone (all its services) or for one service.
-- At sending time: the service's own text, else its zone's text, else the general template.

create table public.template_variants (
  id text primary key default gen_random_uuid()::text,
  type text not null check (type in ('merci_avis', 'correction_manquee', 'renouvellement')),
  zone text,
  prestation_id text references public.prestations (id) on delete cascade,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint template_variants_target check ((zone is null) <> (prestation_id is null)),
  constraint template_variants_one_per_target unique nulls not distinct (type, zone, prestation_id)
);
create index template_variants_prestation_id_idx on public.template_variants (prestation_id);

alter table public.template_variants enable row level security;
create policy "staff all" on public.template_variants for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
