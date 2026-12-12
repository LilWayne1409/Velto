drop policy if exists "owners and admins manage memberships" on public.organization_members;

create policy "owners manage memberships"
on public.organization_members for all to authenticated
using (public.has_organization_role(organization_id, array['owner']))
with check (public.has_organization_role(organization_id, array['owner']));

create policy "admins manage employee memberships"
on public.organization_members for all to authenticated
using (
  public.has_organization_role(organization_id, array['admin'])
  and exists (
    select 1 from public.roles r
    where r.id = organization_members.role_id and r.key = 'employee'
  )
)
with check (
  public.has_organization_role(organization_id, array['admin'])
  and exists (
    select 1 from public.roles r
    where r.id = organization_members.role_id and r.key = 'employee'
  )
);

create function public.guard_membership_organization()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
begin
  if new.organization_id is distinct from old.organization_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Mitgliedschaftszuordnung darf nicht geändert werden' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_membership_organization() from public, anon, authenticated;

create trigger organization_members_guard_identity
before update on public.organization_members
for each row execute function public.guard_membership_organization();

drop policy if exists "members read own membership" on public.organization_members;
create policy "members read own membership" on public.organization_members
for select to authenticated
using (user_id = (select auth.uid()) and is_active);

drop policy if exists "reports tenant select" on public.work_reports;
create policy "reports tenant select" on public.work_reports
for select to authenticated
using (
  public.is_organization_member(organization_id)
  and (
    public.has_organization_role(organization_id, array['owner', 'admin'])
    or employee_id = (select auth.uid())
  )
);

drop policy if exists "reports tenant employee insert" on public.work_reports;
create policy "reports tenant employee insert" on public.work_reports
for insert to authenticated
with check (
  public.is_organization_member(organization_id)
  and employee_id = (select auth.uid())
  and status in ('draft', 'submitted')
  and approved_by is null
  and approved_at is null
  and exists (
    select 1 from public.orders o
    where o.id = work_reports.order_id
      and o.organization_id = work_reports.organization_id
  )
);

drop policy if exists "reports tenant employee update" on public.work_reports;
create policy "reports tenant employee update" on public.work_reports
for update to authenticated
using (
  public.is_organization_member(organization_id)
  and employee_id = (select auth.uid())
  and status = 'draft'
)
with check (
  public.is_organization_member(organization_id)
  and employee_id = (select auth.uid())
  and status = 'draft'
  and approved_by is null
  and approved_at is null
);

create function public.guard_work_report_employee_fields()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
begin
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

revoke all on function public.guard_work_report_employee_fields() from public, anon, authenticated;

create trigger work_reports_guard_employee_fields
before update on public.work_reports
for each row execute function public.guard_work_report_employee_fields();

drop policy if exists "notifications own select" on public.notifications;
create policy "notifications own select" on public.notifications
for select to authenticated
using (
  user_id = (select auth.uid())
  and public.is_organization_member(organization_id)
);

drop policy if exists "notifications own update" on public.notifications;
create policy "notifications own update" on public.notifications
for update to authenticated
using (
  user_id = (select auth.uid())
  and public.is_organization_member(organization_id)
)
with check (
  user_id = (select auth.uid())
  and public.is_organization_member(organization_id)
);

drop policy if exists "activities tenant select" on public.order_activities;
create policy "activities tenant select" on public.order_activities
for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_activities.order_id
      and o.organization_id = order_activities.organization_id
  )
);

drop policy if exists "order history tenant select" on public.order_status_history;
create policy "order history tenant select" on public.order_status_history
for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_status_history.order_id
      and o.organization_id = order_status_history.organization_id
  )
);
