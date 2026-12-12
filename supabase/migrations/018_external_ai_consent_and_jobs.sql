alter table public.organizations
  add column external_ai_processing_consent boolean not null default false,
  add column external_ai_processing_consent_at timestamptz,
  add column external_ai_processing_consent_by uuid references auth.users(id) on delete set null;

alter table public.organizations
  add constraint organizations_external_ai_consent_metadata_check
  check (
    (not external_ai_processing_consent
      and external_ai_processing_consent_at is null
      and external_ai_processing_consent_by is null)
    or (external_ai_processing_consent
      and external_ai_processing_consent_at is not null)
  );

alter table public.ai_runs
  alter column created_by drop not null;

create table public.email_ai_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email_id uuid not null,
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  failure_code text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, email_id),
  foreign key (organization_id, email_id)
    references public.emails (organization_id, id)
    on delete cascade
);

alter table public.email_ai_jobs enable row level security;
revoke all on public.email_ai_jobs from anon, authenticated;
grant all on public.email_ai_jobs to service_role;

create or replace function public.claim_email_ai_job(
  job_organization_id uuid,
  job_email_id uuid,
  allow_reanalysis boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  claimed_job_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required';
  end if;

  if not exists (
    select 1
    from public.emails e
    where e.organization_id = job_organization_id
      and e.id = job_email_id
  ) then
    raise exception 'Email does not belong to organization';
  end if;

  insert into public.email_ai_jobs (organization_id, email_id)
  values (job_organization_id, job_email_id)
  on conflict (organization_id, email_id) do nothing;

  if allow_reanalysis then
    update public.email_ai_jobs
    set status = 'queued',
        failure_code = null,
        completed_at = null,
        updated_at = now()
    where organization_id = job_organization_id
      and email_id = job_email_id
      and status in ('completed', 'failed');
  end if;

  update public.email_ai_jobs
  set status = 'processing',
      attempt_count = attempt_count + 1,
      failure_code = null,
      started_at = now(),
      completed_at = null,
      updated_at = now()
  where organization_id = job_organization_id
    and email_id = job_email_id
    and (
      status = 'queued'
      or (status = 'processing' and started_at < now() - interval '5 minutes')
    )
  returning id into claimed_job_id;

  return claimed_job_id is not null;
end;
$$;

revoke all on function public.claim_email_ai_job(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.claim_email_ai_job(uuid, uuid, boolean) to service_role;

create or replace function public.require_new_order_analysis_for_draft()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'created' and old.status is distinct from new.status
    and not exists (
      select 1
      from public.ai_runs r
      where r.id = new.ai_run_id
        and r.organization_id = new.organization_id
        and r.email_id = new.email_id
        and r.output_json ->> 'classification' = 'new_order'
    )
  then
    raise exception 'Only a new-order analysis can create an order';
  end if;

  return new;
end;
$$;

revoke all on function public.require_new_order_analysis_for_draft() from public, anon, authenticated;

create trigger order_drafts_require_new_order_analysis
before update of status on public.order_drafts
for each row execute function public.require_new_order_analysis_for_draft();
