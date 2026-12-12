begin;

select plan(5);

insert into public.organizations (id, name, slug) values
  ('84000000-0000-4000-8000-000000000001', 'Review Notification Test', 'review-notification-test');

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('84100000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'review-owner@rls-test.invalid', '', now(), now(), now()),
  ('84100000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'review-admin@rls-test.invalid', '', now(), now(), now()),
  ('84100000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'review-employee@rls-test.invalid', '', now(), now(), now());

insert into public.organization_members (organization_id, user_id, role_id)
select '84000000-0000-4000-8000-000000000001', v.user_id, r.id
from (values
  ('84100000-0000-4000-8000-000000000001'::uuid, 'owner'),
  ('84100000-0000-4000-8000-000000000002'::uuid, 'admin'),
  ('84100000-0000-4000-8000-000000000003'::uuid, 'employee')
) as v(user_id, role_key)
join public.roles r on r.key = v.role_key;

insert into public.orders (id, organization_id, order_number, title)
values (
  '84200000-0000-4000-8000-000000000001',
  '84000000-0000-4000-8000-000000000001',
  'REVIEW-001',
  'Review notification order'
);

insert into public.emails (
  id,
  organization_id,
  provider,
  provider_message_id,
  from_address,
  subject,
  received_at,
  processing_status
) values (
  '84300000-0000-4000-8000-000000000001',
  '84000000-0000-4000-8000-000000000001',
  'test',
  'review-notification-email',
  'customer@example.invalid',
  'Service request',
  now(),
  'received'
);

select is(
  (select count(*)::integer
   from public.notifications
   where organization_id = '84000000-0000-4000-8000-000000000001'
     and user_id = '84100000-0000-4000-8000-000000000001'
     and type = 'email_received'
     and entity_type = 'email'
     and entity_id = '84300000-0000-4000-8000-000000000001'),
  1,
  'Incoming email creates an email notification for the owner'
);

select is(
  (select count(*)::integer
   from public.notifications
   where organization_id = '84000000-0000-4000-8000-000000000001'
     and user_id = '84100000-0000-4000-8000-000000000002'
     and type = 'email_received'
     and entity_id = '84300000-0000-4000-8000-000000000001'),
  1,
  'Incoming email creates a notification for each active manager'
);

insert into public.work_reports (
  id, organization_id, order_id, employee_id, report_date, status
) values (
  '84400000-0000-4000-8000-000000000001',
  '84000000-0000-4000-8000-000000000001',
  '84200000-0000-4000-8000-000000000001',
  '84100000-0000-4000-8000-000000000003',
  current_date,
  'submitted'
);

select is(
  (select count(*)::integer
   from public.notifications
   where user_id = '84100000-0000-4000-8000-000000000001'
     and type = 'work_report_submitted'
     and entity_type = 'work_report'
     and entity_id = '84400000-0000-4000-8000-000000000001'),
  1,
  'Submitted work report notifies the owner for review'
);

update public.work_reports
set status = 'approved'
where id = '84400000-0000-4000-8000-000000000001';

select is(
  (select count(*)::integer
   from public.notifications
   where user_id = '84100000-0000-4000-8000-000000000003'
     and type = 'work_report_approved'
     and entity_type = 'work_report'
     and entity_id = '84400000-0000-4000-8000-000000000001'),
  1,
  'Work report approval notifies its employee'
);

select is(
  (select count(*)::integer
   from public.notifications
   where organization_id = '84000000-0000-4000-8000-000000000001'
     and type in ('email_received', 'work_report_submitted', 'work_report_approved')
     and entity_id in (
       '84300000-0000-4000-8000-000000000001',
       '84400000-0000-4000-8000-000000000001'
     )),
  5,
  'Review notifications are scoped to active users of the organization'
);

select * from finish();
rollback;
