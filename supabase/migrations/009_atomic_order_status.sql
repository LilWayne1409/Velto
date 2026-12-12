create or replace function public.update_order_status(
  p_order_id uuid,
  p_organization_id uuid,
  p_status public.order_status
) returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  previous_status public.order_status;
begin
  select o.status
  into previous_status
  from public.orders o
  where o.id = p_order_id
    and o.organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Auftrag nicht gefunden oder keine Berechtigung';
  end if;

  if previous_status = p_status then
    return;
  end if;

  update public.orders
  set status = p_status,
      completed_at = case
        when p_status = 'completed' then now()
        else null
      end
  where id = p_order_id
    and organization_id = p_organization_id;

  insert into public.order_status_history (
    organization_id,
    order_id,
    from_status,
    to_status,
    changed_by
  ) values (
    p_organization_id,
    p_order_id,
    previous_status,
    p_status,
    auth.uid()
  );

  insert into public.order_activities (
    organization_id,
    order_id,
    user_id,
    event_type,
    metadata
  ) values (
    p_organization_id,
    p_order_id,
    auth.uid(),
    'Auftragsstatus geändert',
    jsonb_build_object('from', previous_status, 'to', p_status)
  );
end;
$$;

revoke all on function public.update_order_status(
  uuid,
  uuid,
  public.order_status
) from public;
grant execute on function public.update_order_status(
  uuid,
  uuid,
  public.order_status
) to authenticated;
