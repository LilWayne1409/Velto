create or replace function public.notify_email_to_managers()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.processing_status not in ('received', 'needs_review') then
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
    m.user_id,
    'email_received',
    'Neue E-Mail eingegangen',
    coalesce(nullif(new.subject, ''), new.from_address),
    'email',
    new.id
  from public.organization_members m
  join public.roles r on r.id = m.role_id
  where m.organization_id = new.organization_id
    and m.is_active
    and r.key in ('owner', 'admin')
    and m.user_id is distinct from auth.uid();

  return new;
end;
$$;

revoke all on function public.notify_email_to_managers()
  from public, anon, authenticated;

drop trigger if exists email_received_manager_notification on public.emails;
create trigger email_received_manager_notification
after insert on public.emails
for each row execute function public.notify_email_to_managers();

create or replace function public.notify_work_report_review()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and new.status = 'submitted' then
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
      m.user_id,
      'work_report_submitted',
      'Arbeitsbericht zur Prüfung eingereicht',
      new.report_date::text,
      'work_report',
      new.id
    from public.organization_members m
    join public.roles r on r.id = m.role_id
    where m.organization_id = new.organization_id
      and m.is_active
      and r.key in ('owner', 'admin')
      and m.user_id is distinct from auth.uid();
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'submitted' then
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
        m.user_id,
        'work_report_submitted',
        'Arbeitsbericht zur Prüfung eingereicht',
        new.report_date::text,
        'work_report',
        new.id
      from public.organization_members m
      join public.roles r on r.id = m.role_id
      where m.organization_id = new.organization_id
        and m.is_active
        and r.key in ('owner', 'admin')
        and m.user_id is distinct from auth.uid();
    elsif new.status = 'approved' then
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
        m.user_id,
        'work_report_approved',
        'Arbeitsbericht freigegeben',
        new.report_date::text,
        'work_report',
        new.id
      from public.organization_members m
      where m.organization_id = new.organization_id
        and m.user_id = new.employee_id
        and m.is_active
        and m.user_id is distinct from auth.uid();
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_work_report_review()
  from public, anon, authenticated;

drop trigger if exists work_report_review_notification on public.work_reports;
create trigger work_report_review_notification
after insert or update of status on public.work_reports
for each row execute function public.notify_work_report_review();
