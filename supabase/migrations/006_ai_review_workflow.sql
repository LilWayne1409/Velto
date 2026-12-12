create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email_id uuid not null references public.emails(id) on delete cascade,
  provider_id text not null,
  model text not null,
  prompt_version text not null,
  input_sha256 text not null check (input_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null check (status in ('completed', 'failed')),
  output_json jsonb,
  validation_error text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create index ai_runs_org_email_created_idx
on public.ai_runs (organization_id, email_id, created_at desc);

create table public.order_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email_id uuid not null references public.emails(id) on delete cascade,
  ai_run_id uuid not null references public.ai_runs(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete restrict,
  property_id uuid references public.properties(id) on delete restrict,
  title text not null,
  description text not null,
  priority public.order_priority not null default 'normal',
  missing_information text[] not null default '{}',
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  auto_create_eligible boolean not null default false,
  policy_checks jsonb not null default '{}'::jsonb,
  status text not null default 'pending_review'
    check (status in ('pending_review', 'rejected', 'created')),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  rejected_by uuid references auth.users(id),
  rejected_at timestamptz,
  created_order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, email_id)
);

create index order_drafts_org_status_created_idx
on public.order_drafts (organization_id, status, created_at desc);

create trigger order_drafts_updated_at before update on public.order_drafts
for each row execute function public.set_updated_at();

alter table public.ai_runs enable row level security;
alter table public.order_drafts enable row level security;

create policy "owner admin read ai runs"
on public.ai_runs
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "owner admin insert ai runs"
on public.ai_runs
for insert to authenticated
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and created_by = (select auth.uid())
  and exists (
    select 1
    from public.emails e
    where e.id = ai_runs.email_id
      and e.organization_id = ai_runs.organization_id
  )
);

create policy "owner admin read order drafts"
on public.order_drafts
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "owner admin insert order drafts"
on public.order_drafts
for insert to authenticated
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and exists (
    select 1
    from public.emails e
    where e.id = order_drafts.email_id
      and e.organization_id = order_drafts.organization_id
  )
  and exists (
    select 1
    from public.ai_runs r
    where r.id = order_drafts.ai_run_id
      and r.organization_id = order_drafts.organization_id
      and r.email_id = order_drafts.email_id
  )
);

create policy "owner admin update order drafts"
on public.order_drafts
for update to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
)
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

grant select, insert on public.ai_runs to authenticated;
grant select, insert, update on public.order_drafts to authenticated;

create or replace function public.approve_order_draft(draft_uuid uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  draft public.order_drafts%rowtype;
  new_order_id uuid;
  next_order_number bigint;
  generated_order_number text;
begin
  select d.* into draft
  from public.order_drafts d
  where d.id = draft_uuid
  for update;

  if not found then
    raise exception 'Auftragsentwurf nicht gefunden';
  end if;

  if not public.has_organization_role(
    draft.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung';
  end if;

  if draft.status <> 'pending_review' then
    raise exception 'Auftragsentwurf ist nicht mehr offen';
  end if;

  if draft.customer_id is null or not exists (
    select 1
    from public.customers c
    where c.id = draft.customer_id
      and c.organization_id = draft.organization_id
      and not c.is_archived
  ) then
    raise exception 'Bitte ordne zuerst einen aktiven Kunden zu';
  end if;

  if draft.property_id is not null and not exists (
    select 1
    from public.properties p
    where p.id = draft.property_id
      and p.organization_id = draft.organization_id
      and p.customer_id = draft.customer_id
      and not p.is_archived
  ) then
    raise exception 'Das Objekt gehört nicht zum ausgewählten Kunden';
  end if;

  perform pg_advisory_xact_lock(hashtext(draft.organization_id::text));
  select count(*) + 1 into next_order_number
  from public.orders
  where organization_id = draft.organization_id;
  generated_order_number := 'AUF-' || lpad(next_order_number::text, 5, '0');

  insert into public.orders (
    organization_id,
    order_number,
    title,
    description,
    customer_id,
    property_id,
    status,
    priority,
    invoice_status,
    created_by
  ) values (
    draft.organization_id,
    generated_order_number,
    draft.title,
    draft.description,
    draft.customer_id,
    draft.property_id,
    'new',
    draft.priority,
    'not_created',
    auth.uid()
  )
  returning id into new_order_id;

  update public.order_drafts
  set status = 'created',
      approved_by = auth.uid(),
      approved_at = now(),
      created_order_id = new_order_id
  where id = draft.id;

  update public.emails
  set order_id = new_order_id,
      customer_id = draft.customer_id,
      classification = 'new_order',
      processing_status = 'processed'
  where id = draft.email_id
    and organization_id = draft.organization_id;

  insert into public.order_activities (
    organization_id,
    order_id,
    user_id,
    event_type,
    metadata
  ) values (
    draft.organization_id,
    new_order_id,
    auth.uid(),
    'Auftrag aus freigegebenem E-Mail-Entwurf erstellt',
    jsonb_build_object('email_id', draft.email_id, 'ai_run_id', draft.ai_run_id)
  );

  return new_order_id;
end;
$$;

revoke all on function public.approve_order_draft(uuid) from public;
grant execute on function public.approve_order_draft(uuid) to authenticated;

