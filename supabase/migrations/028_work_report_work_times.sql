alter table public.work_reports
  add column work_started_at timestamptz,
  add column work_ended_at timestamptz,
  add constraint work_report_work_time_order check (
    work_started_at is null or work_ended_at is null or work_ended_at >= work_started_at
  );

create function public.update_work_report_times(
  p_organization_id uuid,
  p_report_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz
) returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  report public.work_reports%rowtype;
begin
  if auth.uid() is null or not public.is_organization_member(p_organization_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into report from public.work_reports
  where id = p_report_id and organization_id = p_organization_id for update;
  if not found or not (
    public.has_organization_role(p_organization_id, array['owner', 'admin'])
    or (report.employee_id = auth.uid() and report.status in ('draft', 'submitted'))
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  update public.work_reports
  set work_started_at = p_started_at, work_ended_at = p_ended_at
  where id = p_report_id and organization_id = p_organization_id;
end;
$$;

revoke all on function public.update_work_report_times(uuid, uuid, timestamptz, timestamptz) from public;
grant execute on function public.update_work_report_times(uuid, uuid, timestamptz, timestamptz) to authenticated;
