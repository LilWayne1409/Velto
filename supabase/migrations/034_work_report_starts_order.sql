create or replace function public.start_order_for_submitted_report()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_status public.order_status;
begin
  if new.status <> 'submitted'
     or (tg_op = 'UPDATE' and old.status is not distinct from new.status) then
    return new;
  end if;

  select status into current_status
  from public.orders
  where id = new.order_id and organization_id = new.organization_id
  for update;

  if not found then
    raise exception 'Auftrag nicht gefunden oder keine Berechtigung' using errcode = '42501';
  end if;

  if current_status = 'new' then
    perform public.update_order_status(new.order_id, new.organization_id, 'in_progress');
  end if;
  return new;
end;
$$;

revoke all on function public.start_order_for_submitted_report() from public, anon, authenticated;

create trigger work_report_starts_order
after insert or update of status on public.work_reports
for each row execute function public.start_order_for_submitted_report();
