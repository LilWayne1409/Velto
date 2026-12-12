create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  position integer not null check (position > 0),
  description text not null check (length(btrim(description)) between 1 and 2000),
  quantity numeric(12,3) not null check (quantity > 0),
  unit text not null check (length(btrim(unit)) between 1 and 30),
  unit_net_amount numeric(12,2) not null check (unit_net_amount >= 0),
  tax_rate numeric(5,2) not null check (tax_rate between 0 and 100),
  net_amount numeric(12,2) not null check (net_amount >= 0),
  tax_amount numeric(12,2) not null check (tax_amount >= 0),
  gross_amount numeric(12,2) not null check (gross_amount >= 0),
  created_at timestamptz not null default now(),
  unique (invoice_id, position)
);

create index invoice_items_org_invoice_idx
on public.invoice_items (organization_id, invoice_id, position);

alter table public.invoice_items enable row level security;

create policy "invoice items tenant admin select"
on public.invoice_items
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

grant select on public.invoice_items to authenticated;

create or replace function public.create_invoice_from_order(
  p_order_id uuid,
  p_invoice_date date,
  p_due_date date,
  p_description text,
  p_quantity numeric,
  p_unit text,
  p_unit_net_amount numeric,
  p_tax_rate numeric,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  selected_order public.orders%rowtype;
  invoice_id uuid;
  invoice_year integer;
  next_invoice_number bigint;
  generated_invoice_number text;
  resolved_invoice_date date;
  resolved_due_date date;
  line_net numeric(12,2);
  line_tax numeric(12,2);
  line_gross numeric(12,2);
begin
  select o.* into selected_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Auftrag nicht gefunden';
  end if;

  if not public.has_organization_role(
    selected_order.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung';
  end if;

  if selected_order.status <> 'completed' then
    raise exception 'Rechnungen können nur für erledigte Aufträge angelegt werden';
  end if;

  if selected_order.invoice_status <> 'not_created' then
    raise exception 'Für diesen Auftrag ist bereits eine Rechnung angelegt';
  end if;

  if selected_order.customer_id is null or not exists (
    select 1
    from public.customers c
    where c.id = selected_order.customer_id
      and c.organization_id = selected_order.organization_id
      and not c.is_archived
  ) then
    raise exception 'Dem Auftrag muss ein aktiver Kunde zugeordnet sein';
  end if;

  if exists (
    select 1
    from public.invoices i
    where i.organization_id = selected_order.organization_id
      and i.order_id = selected_order.id
  ) then
    raise exception 'Für diesen Auftrag ist bereits eine Rechnung angelegt';
  end if;

  if p_description is null
    or length(btrim(p_description)) not between 1 and 2000
    or p_unit is null
    or length(btrim(p_unit)) not between 1 and 30
    or p_quantity is null
    or p_quantity <= 0
    or p_quantity > 1000000
    or p_unit_net_amount is null
    or p_unit_net_amount < 0
    or p_unit_net_amount > 9999999999.99
    or p_tax_rate is null
    or p_tax_rate < 0
    or p_tax_rate > 100
  then
    raise exception 'Ungültige Rechnungsposition';
  end if;

  resolved_invoice_date := coalesce(p_invoice_date, current_date);
  resolved_due_date := coalesce(p_due_date, resolved_invoice_date + 14);
  if resolved_due_date < resolved_invoice_date then
    raise exception 'Das Fälligkeitsdatum darf nicht vor dem Rechnungsdatum liegen';
  end if;

  line_net := round(p_quantity * p_unit_net_amount, 2);
  line_tax := round(line_net * p_tax_rate / 100, 2);
  line_gross := line_net + line_tax;
  if line_net > 9999999999.99
    or line_tax > 9999999999.99
    or line_gross > 9999999999.99
  then
    raise exception 'Der Rechnungsbetrag überschreitet den zulässigen Höchstbetrag';
  end if;

  invoice_year := extract(year from resolved_invoice_date)::integer;
  perform pg_advisory_xact_lock(
    hashtext(selected_order.organization_id::text),
    invoice_year
  );

  select count(*) + 1
  into next_invoice_number
  from public.invoices i
  where i.organization_id = selected_order.organization_id
    and i.invoice_number like ('RE-' || invoice_year::text || '-%');

  generated_invoice_number := 'RE-' || invoice_year::text || '-'
    || lpad(next_invoice_number::text, 5, '0');

  insert into public.invoices (
    organization_id,
    order_id,
    customer_id,
    invoice_number,
    invoice_date,
    due_date,
    net_amount,
    tax_amount,
    gross_amount,
    currency,
    status,
    notes,
    created_by
  ) values (
    selected_order.organization_id,
    selected_order.id,
    selected_order.customer_id,
    generated_invoice_number,
    resolved_invoice_date,
    resolved_due_date,
    line_net,
    line_tax,
    line_gross,
    selected_order.currency,
    'open',
    nullif(btrim(coalesce(p_notes, '')), ''),
    auth.uid()
  )
  returning id into invoice_id;

  insert into public.invoice_items (
    organization_id,
    invoice_id,
    position,
    description,
    quantity,
    unit,
    unit_net_amount,
    tax_rate,
    net_amount,
    tax_amount,
    gross_amount
  ) values (
    selected_order.organization_id,
    invoice_id,
    1,
    btrim(p_description),
    p_quantity,
    btrim(p_unit),
    p_unit_net_amount,
    p_tax_rate,
    line_net,
    line_tax,
    line_gross
  );

  update public.orders
  set invoice_status = 'open'
  where id = selected_order.id;

  insert into public.order_activities (
    organization_id,
    order_id,
    user_id,
    event_type,
    metadata
  ) values (
    selected_order.organization_id,
    selected_order.id,
    auth.uid(),
    'Rechnung erstellt',
    jsonb_build_object(
      'invoice_id', invoice_id,
      'invoice_number', generated_invoice_number
    )
  );

  return invoice_id;
end;
$$;

revoke all on function public.create_invoice_from_order(
  uuid, date, date, text, numeric, text, numeric, numeric, text
) from public;
grant execute on function public.create_invoice_from_order(
  uuid, date, date, text, numeric, text, numeric, numeric, text
) to authenticated;
