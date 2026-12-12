create or replace function public.enqueue_inbound_email_ai_job()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.processing_status in ('received', 'needs_review') then
    insert into public.email_ai_jobs (organization_id, email_id)
    values (new.organization_id, new.id)
    on conflict (organization_id, email_id) do nothing;
  end if;
  return new;
end;
$$;
