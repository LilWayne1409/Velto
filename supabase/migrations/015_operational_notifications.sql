create index if not exists notifications_organization_user_created_idx
  on public.notifications (organization_id, user_id, created_at desc);

create or replace function public.notify_order_assignment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  assigned_order public.orders%rowtype;
begin
  select o.*
  into assigned_order
  from public.orders o
  join public.organization_members m
    on m.organization_id = new.organization_id
   and m.user_id = new.user_id
   and m.is_active
  where o.organization_id = new.organization_id
    and o.id = new.order_id;

  if not found then
    return new;
  end if;

  insert into public.notifications (
    organization_id,
    user_id,
    type,
    title,
    message,
    entity_type,
    entity_id
  ) values (
    new.organization_id,
    new.user_id,
    'order_assigned',
    'Neuer Auftrag zugewiesen',
    assigned_order.order_number || ' · ' || assigned_order.title,
    'order',
    assigned_order.id
  );

  return new;
end;
$$;

revoke all on function public.notify_order_assignment()
  from public, anon, authenticated;

drop trigger if exists order_assignment_notification on public.order_assignments;
create trigger order_assignment_notification
after insert on public.order_assignments
for each row execute function public.notify_order_assignment();

create or replace function public.notify_assignees_of_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  insert into public.notifications (
    organization_id,
    user_id,
    type,
    title,
    message,
    entity_type,
    entity_id
  )
  select
    new.organization_id,
    a.user_id,
    'order_status',
    'Auftragsstatus geändert',
    new.order_number || ': ' || old.status::text || ' → ' || new.status::text,
    'order',
    new.id
  from public.order_assignments a
  join public.organization_members m
    on m.organization_id = a.organization_id
   and m.user_id = a.user_id
   and m.is_active
  where a.organization_id = new.organization_id
    and a.order_id = new.id
    and a.user_id is distinct from auth.uid();

  return new;
end;
$$;

revoke all on function public.notify_assignees_of_order_status_change()
  from public, anon, authenticated;

drop trigger if exists order_status_change_notifications on public.orders;
create trigger order_status_change_notifications
after update of status on public.orders
for each row execute function public.notify_assignees_of_order_status_change();
