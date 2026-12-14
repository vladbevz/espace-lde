-- Campaigns: one-off e-mails she writes herself (e.g. Black Friday).
-- Recipients are fixed at launch (campaign_recipients) and sent within the daily e-mail quota;
-- whatever does not fit today leaves with the next daily run.

create table public.campaigns (
  id text primary key default gen_random_uuid()::text,
  subject text not null default '',
  body text not null default '',
  audience jsonb not null default '{"zone": null, "sinceMonths": null}'::jsonb,
  status text not null default 'brouillon' check (status in ('brouillon', 'en_cours', 'envoyee')),
  created_at timestamptz not null default now(),
  launched_at timestamptz,
  finished_at timestamptz,
  total integer not null default 0,
  sent integer not null default 0,
  failed integer not null default 0
);

create table public.campaign_recipients (
  campaign_id text not null references public.campaigns (id) on delete cascade,
  client_id text not null references public.clients (id) on delete cascade,
  -- ignore = not sent on purpose (unsubscribed meanwhile, or test mode)
  status text not null default 'en_attente' check (status in ('en_attente', 'envoye', 'erreur', 'ignore')),
  sent_at timestamptz,
  error text,
  provider_id text,
  primary key (campaign_id, client_id)
);
create index campaign_recipients_client_id_idx on public.campaign_recipients (client_id);
create index campaign_recipients_pending_idx on public.campaign_recipients (campaign_id) where status = 'en_attente';
create index campaign_recipients_sent_at_idx on public.campaign_recipients (sent_at) where status = 'envoye';

alter table public.campaigns enable row level security;
create policy "staff all" on public.campaigns for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
alter table public.campaign_recipients enable row level security;
create policy "staff all" on public.campaign_recipients for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
