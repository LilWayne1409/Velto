create table public.offline_order_requests (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requester_id uuid not null references auth.users(id),
  title text not null check (length(btrim(title)) between 3 and 160),
  description text not null default '' check (length(description) <= 5000),
  customer_name text not null check (length(btrim(customer_name)) between 2 and 200),
  property_address text not null default '' check (length(property_address) <= 300),
  contact_name text not null default '' check (length(contact_name) <= 150),
  contact_phone text not null default '' check (length(contact_phone) <= 50),
  contact_email text not null default '' check (length(contact_email) <= 254),
  requested_date date,
  priority public.order_priority not null default 'normal',
  status text not null default 'pending_review'
    check (status in ('pending_review', 'created', 'rejected')),
  created_order_id uuid references public.orders(id) on delete set null,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  rejection_reason text check (length(rejection_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index offline_order_requests_org_status_created_idx
on public.offline_order_requests (organization_id, status, created_at desc);

create index offline_order_requests_requester_created_idx
on public.offline_order_requests (requester_id, created_at desc);

create trigger offline_order_requests_updated_at
before update on public.offline_order_requests
for each row execute function public.set_updated_at();

alter table public.offline_order_requests enable row level security;

grant select, insert on public.offline_order_requests to authenticated;

create policy "members read own offline order requests"
on public.offline_order_requests
for select to authenticated
using (
  requester_id = (select auth.uid())
  and public.is_organization_member(organization_id)
);

create policy "owner admin read offline order requests"
on public.offline_order_requests
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "members submit offline order requests"
on public.offline_order_requests
for insert to authenticated
with check (
  requester_id = (select auth.uid())
  and status = 'pending_review'
  and created_order_id is null
  and reviewed_by is null
  and reviewed_at is null
  and public.is_organization_member(organization_id)
);

create or replace function public.create_order_from_offline_request(
  p_request_id uuid,
  p_customer_id uuid,
  p_property_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_row public.offline_order_requests%rowtype;
  new_order_id uuid;
  order_description text;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  select r.* into request_row
  from public.offline_order_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Offline-Auftragsanfrage nicht gefunden';
  end if;

  if not public.has_organization_role(
    request_row.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung';
  end if;

  if request_row.status <> 'pending_review' then
    raise exception 'Offline-Auftragsanfrage ist nicht mehr offen';
  end if;

  if not exists (
    select 1
    from public.customers c
    where c.id = p_customer_id
      and c.organization_id = request_row.organization_id
      and not c.is_archived
  ) then
    raise exception 'Bitte wähle einen aktiven Kunden dieses Unternehmens';
  end if;

  if p_property_id is not null and not exists (
    select 1
    from public.properties p
    where p.id = p_property_id
      and p.organization_id = request_row.organization_id
      and p.customer_id = p_customer_id
      and not p.is_archived
  ) then
    raise exception 'Das Objekt gehört nicht zum ausgewählten Kunden';
  end if;

  order_description := concat_ws(
    E'\n\n',
    nullif(request_row.description, ''),
    case
      when nullif(btrim(request_row.property_address), '') is not null
        then 'Angegebene Objektadresse: ' || btrim(request_row.property_address)
      else null
    end
  );

  insert into public.orders (
    organization_id,
    order_number,
    title,
    description,
    customer_id,
    property_id,
    contact_name,
    contact_phone,
    contact_email,
    requested_date,
    status,
    priority,
    invoice_status,
    source,
    created_by
  ) values (
    request_row.organization_id,
    'AUF-OFF-' || upper(replace(request_row.id::text, '-', '')),
    request_row.title,
    nullif(order_description, ''),
    p_customer_id,
    p_property_id,
    nullif(request_row.contact_name, ''),
    nullif(request_row.contact_phone, ''),
    nullif(request_row.contact_email, ''),
    request_row.requested_date,
    'new',
    request_row.priority,
    'not_created',
    'offline_request',
    auth.uid()
  )
  returning id into new_order_id;

  update public.offline_order_requests
  set status = 'created',
      created_order_id = new_order_id,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = request_row.id;

  insert into public.order_activities (
    organization_id,
    order_id,
    user_id,
    event_type,
    metadata
  ) values (
    request_row.organization_id,
    new_order_id,
    auth.uid(),
    'Offline-Auftragsanfrage geprüft und Auftrag erstellt',
    jsonb_build_object(
      'offline_order_request_id', request_row.id,
      'requester_id', request_row.requester_id
    )
  );

  return new_order_id;
end;
$$;

revoke all on function public.create_order_from_offline_request(uuid, uuid, uuid)
from public;
grant execute on function public.create_order_from_offline_request(uuid, uuid, uuid)
to authenticated;

create or replace function public.reject_offline_order_request(
  p_request_id uuid,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_row public.offline_order_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  select r.* into request_row
  from public.offline_order_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Offline-Auftragsanfrage nicht gefunden';
  end if;

  if not public.has_organization_role(
    request_row.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung';
  end if;

  if request_row.status <> 'pending_review' then
    raise exception 'Offline-Auftragsanfrage ist nicht mehr offen';
  end if;

  update public.offline_order_requests
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      rejection_reason = nullif(btrim(p_reason), '')
  where id = request_row.id;
end;
$$;

revoke all on function public.reject_offline_order_request(uuid, text)
from public;
grant execute on function public.reject_offline_order_request(uuid, text)
to authenticated;
