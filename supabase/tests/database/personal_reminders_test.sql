begin;
select plan(10);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at) values
('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'reminder-owner@rls-test.invalid', '', now(), now(), now()),
('10000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'reminder-worker@rls-test.invalid', '', now(), now(), now()),
('10000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'reminder-other@rls-test.invalid', '', now(), now(), now()),
('20000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'reminder-tenant-b@rls-test.invalid', '', now(), now(), now());
insert into public.organizations (id, name, slug) values
('30000000-0000-4000-8000-000000000001', 'Reminder A', 'reminder-a'),
('30000000-0000-4000-8000-000000000002', 'Reminder B', 'reminder-b');
insert into public.organization_members (organization_id, user_id, role_id, is_active)
select v.org, v.uid, r.id, true from (values
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000001'::uuid, 'owner'),
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000002'::uuid, 'employee'),
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000003'::uuid, 'employee'),
('30000000-0000-4000-8000-000000000002'::uuid, '20000000-0000-4000-8000-000000000001'::uuid, 'owner')
) v(org, uid, role_key) join public.roles r on r.key = v.role_key;
insert into public.orders (id, organization_id, order_number, title) values
('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'REM-A1', 'Assigned order'),
('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'REM-A2', 'Unassigned order'),
('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', 'REM-B', 'Other tenant order');
insert into public.order_assignments (organization_id, order_id, user_id) values
('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$insert into public.reminders (id,organization_id,user_id,order_id,title,due_at)
  values ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','Check work',now())$$,
  'Employee can create an own reminder for an assigned order');
select throws_ok($$insert into public.reminders (organization_id,user_id,order_id,title,due_at)
  values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000002','Check other',now())$$,
  '42501', null, 'Employee cannot link an unassigned order');
select throws_ok($$insert into public.reminders (organization_id,user_id,order_id,title,due_at)
  values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000003','Check foreign',now())$$,
  '42501', null, 'Employee cannot link a foreign-tenant order');
select throws_ok($$insert into public.reminders (organization_id,user_id,title,due_at)
  values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','Other user',now())$$,
  '42501', null, 'Employee cannot create a reminder for another user');
select throws_ok($$update public.reminders set order_id = '40000000-0000-4000-8000-000000000002'
  where id = '50000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'Employee cannot change an order link to an invisible order');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.reminders where id = '50000000-0000-4000-8000-000000000001'), 0,
  'Other employee cannot see the personal reminder');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.reminders where id = '50000000-0000-4000-8000-000000000001'), 0,
  'Owner cannot see another member personal reminder');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.reminders where id = '50000000-0000-4000-8000-000000000001'), 0,
  'Other tenant cannot see the reminder');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
delete from public.order_assignments where order_id = '40000000-0000-4000-8000-000000000001'
  and user_id = '10000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$update public.reminders set completed_at = now()
  where id = '50000000-0000-4000-8000-000000000001'$$,
  'An owned reminder can be completed after order access is lost');
select is((select count(*)::integer from public.reminders where id = '50000000-0000-4000-8000-000000000001' and completed_at is not null), 1,
  'Completion is saved');
select * from finish();
rollback;
