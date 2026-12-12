create table public.email_reply_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email_id uuid not null,
  source_ai_run_id uuid,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  status text not null default 'draft'
    check (status in ('draft', 'approved')),
  created_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, email_id),
  foreign key (organization_id, email_id)
    references public.emails(organization_id, id)
    on delete cascade,
  foreign key (organization_id, source_ai_run_id, email_id)
    references public.ai_runs(organization_id, id, email_id)
    on delete restrict,
  check (
    (status = 'draft' and approved_by is null and approved_at is null)
    or (status = 'approved' and approved_by is not null and approved_at is not null)
  )
);

create index email_reply_drafts_org_status_created_idx
on public.email_reply_drafts (organization_id, status, created_at desc);

create trigger email_reply_drafts_updated_at
before update on public.email_reply_drafts
for each row execute function public.set_updated_at();

alter table public.email_reply_drafts enable row level security;

create policy "owner admin read email reply drafts"
on public.email_reply_drafts
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "owner admin insert email reply drafts"
on public.email_reply_drafts
for insert to authenticated
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and created_by = (select auth.uid())
  and status = 'draft'
  and approved_by is null
  and approved_at is null
);

create policy "owner admin update email reply drafts"
on public.email_reply_drafts
for update to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and status = 'draft'
)
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and status = 'draft'
  and approved_by is null
  and approved_at is null
);

revoke all on public.email_reply_drafts from authenticated;
grant select, insert on public.email_reply_drafts to authenticated;
grant update (body, source_ai_run_id)
on public.email_reply_drafts to authenticated;

create or replace function public.approve_email_reply(p_reply_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  reply_draft public.email_reply_drafts%rowtype;
begin
  select d.* into reply_draft
  from public.email_reply_drafts d
  where d.id = p_reply_id
  for update;

  if not found then
    raise exception 'Antwortentwurf nicht gefunden';
  end if;

  if not public.has_organization_role(
    reply_draft.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;

  if reply_draft.status <> 'draft' then
    raise exception 'Antwortentwurf ist nicht mehr offen';
  end if;

  update public.email_reply_drafts
  set status = 'approved',
      approved_by = auth.uid(),
      approved_at = now()
  where id = reply_draft.id;

  return 'approved';
end;
$$;

revoke all on function public.approve_email_reply(uuid) from public;
grant execute on function public.approve_email_reply(uuid) to authenticated;
