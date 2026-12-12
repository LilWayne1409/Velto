grant select (html_body) on public.emails to service_role;

create or replace function public.enqueue_inbound_email_ai_job()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.processing_status in ('received', 'needs_review')
    and exists (
      select 1 from public.organizations o
      where o.id = new.organization_id
        and o.external_ai_processing_consent
    )
  then
    insert into public.email_ai_jobs (organization_id, email_id)
    values (new.organization_id, new.id)
    on conflict (organization_id, email_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.enqueue_inbound_email_ai_job() from public, anon, authenticated;

create trigger enqueue_inbound_email_ai_job
after update of processing_status on public.emails
for each row execute function public.enqueue_inbound_email_ai_job();
