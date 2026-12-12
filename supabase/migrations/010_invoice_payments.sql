create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  paid_at date not null default current_date,
  note text check (note is null or length(note) <= 1000),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index invoice_payments_org_invoice_idx
on public.invoice_payments (organization_id, invoice_id, paid_at desc);

alter table public.invoice_payments enable row level security;

create policy "invoice payments tenant admin select"
on public.invoice_payments
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

grant select on public.invoice_payments to authenticated;

create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_paid_at date,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  selected_invoice public.invoices%rowtype;
  next_paid_amount numeric(12,2);
  next_status public.invoice_status;
  resolved_paid_at date;
  resolved_note text;
begin
  select i.* into selected_invoice
  from public.invoices i
  where i.id = p_invoice_id
  for update;

  if not found then
    raise exception 'Rechnung nicht gefunden';
  end if;

  if not public.has_organization_role(
    selected_invoice.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung';
  end if;

  if selected_invoice.status in ('paid', 'cancelled') then
    raise exception 'Für diese Rechnung können keine Zahlungen mehr erfasst werden';
  end if;

  if p_amount is null
    or p_amount <= 0
    or p_amount > 9999999999.99
    or p_amount <> round(p_amount, 2)
    or p_amount > selected_invoice.gross_amount - selected_invoice.paid_amount
  then
    raise exception 'Der Zahlungsbetrag muss positiv sein und darf den offenen Betrag nicht überschreiten';
  end if;

  if p_note is not null and length(p_note) > 1000 then
    raise exception 'Der Zahlungshinweis darf höchstens 1000 Zeichen enthalten';
  end if;

  resolved_paid_at := coalesce(p_paid_at, current_date);
  resolved_note := nullif(btrim(coalesce(p_note, '')), '');
  next_paid_amount := selected_invoice.paid_amount + p_amount;
  next_status := case
    when next_paid_amount = selected_invoice.gross_amount then 'paid'::public.invoice_status
    when selected_invoice.due_date < current_date then 'overdue'::public.invoice_status
    else 'partially_paid'::public.invoice_status
  end;

  insert into public.invoice_payments (
    organization_id,
    invoice_id,
    amount,
    paid_at,
    note,
    created_by
  ) values (
    selected_invoice.organization_id,
    selected_invoice.id,
    p_amount,
    resolved_paid_at,
    resolved_note,
    auth.uid()
  );

  update public.invoices
  set paid_amount = next_paid_amount,
      paid_at = case
        when next_status = 'paid' then resolved_paid_at
        else null
      end,
      status = next_status,
      updated_at = now()
  where id = selected_invoice.id
    and organization_id = selected_invoice.organization_id;

  if selected_invoice.order_id is not null then
    update public.orders
    set invoice_status = next_status
    where id = selected_invoice.order_id
      and organization_id = selected_invoice.organization_id;

    insert into public.order_activities (
      organization_id,
      order_id,
      user_id,
      event_type,
      metadata
    ) values (
      selected_invoice.organization_id,
      selected_invoice.order_id,
      auth.uid(),
      'Rechnungszahlung erfasst',
      jsonb_build_object(
        'invoice_id', selected_invoice.id,
        'invoice_number', selected_invoice.invoice_number,
        'amount', p_amount,
        'paid_amount', next_paid_amount,
        'status', next_status
      )
    );
  end if;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, numeric, date, text) from public;
grant execute on function public.record_invoice_payment(uuid, numeric, date, text) to authenticated;
