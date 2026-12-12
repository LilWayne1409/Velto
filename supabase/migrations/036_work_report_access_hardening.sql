create or replace function public.guard_work_report_employee_fields()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and new.organization_id is distinct from old.organization_id then
    raise exception 'Berichte dürfen nicht in ein anderes Unternehmen verschoben werden' using errcode = '42501';
  end if;

  if auth.uid() is not null
     and not public.has_organization_role(old.organization_id, array['owner', 'admin'])
     and (new.id, new.organization_id, new.order_id, new.employee_id, new.status, new.approved_by, new.approved_at)
       is distinct from
       (old.id, old.organization_id, old.order_id, old.employee_id, old.status, old.approved_by, old.approved_at) then
    raise exception 'Berichtszuordnung und Freigabe dürfen nicht geändert werden' using errcode = '42501';
  end if;
  return new;
end;
$$;

create function public.guard_work_report_order_availability()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare
  current_status public.order_status;
  archived boolean;
begin
  if tg_op = 'UPDATE' then
    if new.status <> 'submitted' or old.status is not distinct from new.status then
      return new;
    end if;
  end if;

  select status, is_archived into current_status, archived
  from public.orders
  where id = new.order_id and organization_id = new.organization_id
  for update;

  if not found or archived or current_status = 'cancelled' then
    raise exception 'Auftrag nicht verfügbar oder keine Berechtigung' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_work_report_order_availability() from public, anon, authenticated;

create trigger work_reports_guard_order_availability
before insert or update of status on public.work_reports
for each row execute function public.guard_work_report_order_availability();
