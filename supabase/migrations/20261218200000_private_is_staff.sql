-- Security advisor: public.is_staff() (security definer) was callable through the API (/rest/v1/rpc/is_staff).
-- Move it to a schema the API does not expose; policies keep the same rule, only the function they call changes.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_users where user_id = (select auth.uid()));
$$;
revoke all on function private.is_staff() from public, anon;
grant execute on function private.is_staff() to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'clients', 'prestations', 'visits', 'email_templates', 'settings', 'reminder_statuses',
    'email_logs', 'campaigns', 'campaign_recipients', 'custom_templates'
  ] loop
    execute format(
      'alter policy "staff all" on public.%I using ((select private.is_staff())) with check ((select private.is_staff()))', t
    );
  end loop;
end $$;

-- The old function stays (no drop) but can no longer be called by anyone through the API.
revoke all on function public.is_staff() from public, anon, authenticated;
