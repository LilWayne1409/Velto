begin;

select plan(8);

insert into public.organizations (id, name, slug) values
  ('83000000-0000-4000-8000-000000000001', 'Notification Test', 'notification-test');

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('83100000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'notification-owner@rls-test.invalid', '', now(), now(), now()),
  ('83100000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'notification-employee-a@rls-test.invalid', '', now(), now(), now()),
  ('83100000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'notification-employee-b@rls-test.invalid', '', now(), now(), now());

insert into public.organization_members (organization_id, user_id, role_id)
select '83000000-0000-4000-8000-000000000001', v.user_id, r.id
from (values
  ('83100000-0000-4000-8000-000000000001'::uuid, 'owner'),
  ('83100000-0000-4000-8000-000000000002'::uuid, 'employee'),
  ('83100000-0000-4000-8000-000000000003'::uuid, 'employee')
) as v(user_id, role_key)
join public.roles r on r.key = v.role_key;

insert into public.orders (id, organization_id, order_number, title)
values (
  '83200000-0000-4000-8000-000000000001',
  '83000000-0000-4000-8000-000000000001',
  'NOTIFY-001',
  'Notification test order'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '83100000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"83100000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

insert into public.order_assignments (organization_id, order_id, user_id) values
  ('83000000-0000-4000-8000-000000000001',
   '83200000-0000-4000-8000-000000000001',
   '83100000-0000-4000-8000-000000000002'),
  ('83000000-0000-4000-8000-000000000001',
   '83200000-0000-4000-8000-000000000001',
   '83100000-0000-4000-8000-000000000003');

reset role;

select is(
  (select count(*)::integer
   from public.notifications
   where organization_id = '83000000-0000-4000-8000-000000000001'
     and user_id = '83100000-0000-4000-8000-000000000002'
     and type = 'order_assigned'
     and entity_type = 'order'
     and entity_id = '83200000-0000-4000-8000-000000000001'),
  1,
  'Assignment creates a tenant-scoped notification for the assigned employee'
);

select is(
  (select count(*)::integer
   from public.notifications
   where organization_id = '83000000-0000-4000-8000-000000000001'
     and user_id = '83100000-0000-4000-8000-000000000003'
     and type = 'order_assigned'
     and entity_id = '83200000-0000-4000-8000-000000000001'),
  1,
  'Each assigned employee receives their own notification'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '83100000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"83100000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer
   from public.notifications
   where entity_id = '83200000-0000-4000-8000-000000000001'),
  1,
  'Employees can read only their own notifications'
);

select lives_ok(
  $$select public.update_order_status(
      '83200000-0000-4000-8000-000000000001',
      '83000000-0000-4000-8000-000000000001',
      'in_progress'
    )$$,
  'An assigned employee can change the order status'
);

select is(
  (select count(*)::integer
   from public.notifications
   where type = 'order_status'
     and entity_id = '83200000-0000-4000-8000-000000000001'),
  0,
  'An employee is not notified about their own status change'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '83100000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"83100000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select lives_ok(
  $$select public.update_order_status(
      '83200000-0000-4000-8000-000000000001',
      '83000000-0000-4000-8000-000000000001',
      'completed'
    )$$,
  'A manager can change the order status'
);

reset role;

select is(
  (select count(*)::integer
   from public.notifications
   where user_id = '83100000-0000-4000-8000-000000000002'
     and type = 'order_status'
     and entity_id = '83200000-0000-4000-8000-000000000001'),
  1,
  'Status changes notify the assigned employee'
);

select is(
  (select count(*)::integer
   from public.notifications
   where user_id = '83100000-0000-4000-8000-000000000003'
     and type = 'order_status'
     and entity_id = '83200000-0000-4000-8000-000000000001'),
  2,
  'Assigned employees receive notifications when another teammate or a manager changes status'
);

select * from finish();
rollback;
