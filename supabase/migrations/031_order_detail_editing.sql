-- The requested time is a local wall-clock time in the organization's timezone.
alter table public.orders add column requested_time time without time zone;

-- Assigned employees keep their existing status workflow, but cannot edit manager fields.
create or replace function public.guard_order_manager_fields()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null
     and not public.has_organization_role(old.organization_id, array['owner', 'admin'])
     and (to_jsonb(new) - array['status', 'completed_at', 'updated_at'])
       is distinct from (to_jsonb(old) - array['status', 'completed_at', 'updated_at']) then
    raise exception 'Nur Owner und Admins können Auftragsdetails bearbeiten' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger orders_guard_manager_fields before update on public.orders
for each row execute function public.guard_order_manager_fields();

create or replace function public.edit_order_details(
  p_organization_id uuid,
  p_order_id uuid,
  p_expected_updated_at timestamptz,
  p_details jsonb,
  p_employee_ids uuid[]
) returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  previous public.orders%rowtype;
  customer uuid := nullif(p_details->>'customer_id', '')::uuid;
  property uuid := nullif(p_details->>'property_id', '')::uuid;
  title text := btrim(p_details->>'title');
  description text := nullif(btrim(p_details->>'description'), '');
  contact_name text := nullif(btrim(p_details->>'contact_name'), '');
  contact_phone text := nullif(btrim(p_details->>'contact_phone'), '');
  contact_email text := nullif(btrim(p_details->>'contact_email'), '');
  requested_date date := nullif(p_details->>'requested_date', '')::date;
  requested_time time := nullif(p_details->>'requested_time', '')::time;
  priority public.order_priority := (p_details->>'priority')::public.order_priority;
  price numeric := nullif(p_details->>'agreed_price', '')::numeric;
  changed_fields text[] := '{}';
  employee_id uuid;
  assignments_changed boolean := false;
begin
  if not public.has_organization_role(p_organization_id, array['owner', 'admin']) then
    raise exception 'Keine Berechtigung zur Auftragsbearbeitung' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or p_details is null or p_employee_ids is null
     or array_position(p_employee_ids, null) is not null
     or cardinality(p_employee_ids) > 500
     or cardinality(p_employee_ids) <> (select count(distinct id) from unnest(p_employee_ids) as u(id))
     or title is null or length(title) not between 3 and 200
     or length(description) > 10000 or length(contact_name) > 200
     or length(contact_phone) > 100 or length(contact_email) > 254
     or (contact_email is not null and contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
     or priority is null or (property is not null and customer is null)
     or (requested_time is not null and requested_date is null)
     or (price is not null and (price < 0 or price > 9999999999.99 or scale(price) > 2)) then
    raise exception 'Ungültige Auftragsdaten' using errcode = '22023';
  end if;

  select * into previous from public.orders
  where id = p_order_id and organization_id = p_organization_id for update;
  if not found then
    raise exception 'Auftrag nicht gefunden' using errcode = 'P0002';
  end if;
  if previous.updated_at is distinct from p_expected_updated_at then
    raise exception 'Der Auftrag wurde zwischenzeitlich geändert' using errcode = '40001';
  end if;
  if customer is not null and not exists (
    select 1 from public.customers c where c.id = customer and c.organization_id = p_organization_id
      and (not c.is_archived or c.id = previous.customer_id)
  ) then
    raise exception 'Ungültiger Kunde' using errcode = '22023';
  end if;
  if property is not null and not exists (
    select 1 from public.properties p where p.id = property and p.organization_id = p_organization_id
      and p.customer_id = customer and (not p.is_archived or p.id = previous.property_id)
  ) then
    raise exception 'Einsatzort gehört nicht zum ausgewählten Kunden' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(p_employee_ids) as chosen(id)
    where not exists (
      select 1 from public.order_assignments a
      where a.organization_id = p_organization_id and a.order_id = p_order_id and a.user_id = chosen.id
    ) and not exists (
      select 1 from public.organization_members m join public.roles r on r.id = m.role_id
      where m.organization_id = p_organization_id and m.user_id = chosen.id
        and m.is_active and r.key = 'employee'
    )
  ) then
    raise exception 'Nur aktive Mitarbeitende dieses Unternehmens können zugewiesen werden' using errcode = '22023';
  end if;

  if previous.title is distinct from title then changed_fields := array_append(changed_fields, 'Titel'); end if;
  if previous.description is distinct from description then changed_fields := array_append(changed_fields, 'Beschreibung'); end if;
  if previous.customer_id is distinct from customer then changed_fields := array_append(changed_fields, 'Kunde'); end if;
  if previous.property_id is distinct from property then changed_fields := array_append(changed_fields, 'Einsatzort'); end if;
  if (previous.contact_name, previous.contact_phone, previous.contact_email) is distinct from (contact_name, contact_phone, contact_email) then
    changed_fields := array_append(changed_fields, 'Ansprechpartner');
  end if;
  if previous.priority is distinct from priority then changed_fields := array_append(changed_fields, 'Priorität'); end if;
  if (previous.requested_date, previous.requested_time) is distinct from (requested_date, requested_time) then
    changed_fields := array_append(changed_fields, 'Termin');
  end if;
  if previous.agreed_price is distinct from price then changed_fields := array_append(changed_fields, 'Preis'); end if;

  if cardinality(changed_fields) > 0 then
    update public.orders set title = edit_order_details.title, description = edit_order_details.description,
      customer_id = customer, property_id = property,
      contact_name = edit_order_details.contact_name, contact_phone = edit_order_details.contact_phone,
      contact_email = edit_order_details.contact_email, requested_date = edit_order_details.requested_date,
      requested_time = edit_order_details.requested_time, priority = edit_order_details.priority,
      agreed_price = price
    where id = p_order_id and organization_id = p_organization_id;
    insert into public.order_activities (organization_id, order_id, user_id, event_type, metadata)
    values (p_organization_id, p_order_id, auth.uid(), 'Auftrag bearbeitet',
      jsonb_build_object('fields', changed_fields,
        'previous_date', previous.requested_date, 'previous_time', previous.requested_time,
        'requested_date', requested_date, 'requested_time', requested_time,
        'previous_price', previous.agreed_price, 'agreed_price', price, 'currency', previous.currency));
  end if;

  for employee_id in select a.user_id from public.order_assignments a
    where a.organization_id = p_organization_id and a.order_id = p_order_id
      and not (a.user_id = any(p_employee_ids))
  loop
    assignments_changed := true;
    delete from public.order_assignments where organization_id = p_organization_id
      and order_id = p_order_id and user_id = employee_id;
    insert into public.order_activities (organization_id, order_id, user_id, event_type, metadata)
    values (p_organization_id, p_order_id, auth.uid(), 'Mitarbeiterzuweisung entfernt',
      jsonb_build_object('employee_id', employee_id));
  end loop;
  for employee_id in select id from unnest(p_employee_ids) as u(id)
    where not exists (select 1 from public.order_assignments a
      where a.organization_id = p_organization_id and a.order_id = p_order_id and a.user_id = u.id)
  loop
    assignments_changed := true;
    insert into public.order_assignments (organization_id, order_id, user_id, assigned_by)
    values (p_organization_id, p_order_id, employee_id, auth.uid());
    insert into public.order_activities (organization_id, order_id, user_id, event_type, metadata)
    values (p_organization_id, p_order_id, auth.uid(), 'Mitarbeiter zugewiesen',
      jsonb_build_object('employee_id', employee_id));
  end loop;
  -- Assignment-only edits must also invalidate stale edit forms.
  if cardinality(changed_fields) = 0 and assignments_changed then
    update public.orders set updated_at = now()
    where id = p_order_id and organization_id = p_organization_id;
  end if;
end;
$$;

revoke all on function public.edit_order_details(uuid, uuid, timestamptz, jsonb, uuid[]) from public;
grant execute on function public.edit_order_details(uuid, uuid, timestamptz, jsonb, uuid[]) to authenticated;
