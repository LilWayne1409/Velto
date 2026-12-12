-- Existing orders and invoices retain their own currency and amounts.
alter table public.orders alter column currency drop default;

create function public.set_order_organization_currency()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.currency is null then
    select o.currency into new.currency
    from public.organizations o
    where o.id = new.organization_id;
    if new.currency is null or new.currency not in ('EUR', 'USD', 'GBP', 'CHF') then
      raise exception 'Die Unternehmenswährung ist nicht unterstützt';
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_default_organization_currency
before insert on public.orders
for each row execute function public.set_order_organization_currency();

create function public.organization_order_currency_ready()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.orders'::regclass
      and tgname = 'orders_default_organization_currency'
      and tgenabled in ('O', 'A')
      and not tgisinternal
  );
$$;

revoke all on function public.organization_order_currency_ready() from public;
grant execute on function public.organization_order_currency_ready() to authenticated;
