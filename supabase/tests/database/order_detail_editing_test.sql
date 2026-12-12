begin;
select plan(18);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at) values
('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'edit-owner@rls-test.invalid', '', now(), now(), now()),
('10000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'edit-worker@rls-test.invalid', '', now(), now(), now()),
('10000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'edit-admin@rls-test.invalid', '', now(), now(), now()),
('10000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'edit-inactive@rls-test.invalid', '', now(), now(), now()),
('20000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'edit-other@rls-test.invalid', '', now(), now(), now());
insert into public.organizations (id, name, slug) values
('30000000-0000-4000-8000-000000000001', 'Edit A', 'order-edit-a'),
('30000000-0000-4000-8000-000000000002', 'Edit B', 'order-edit-b');
insert into public.organization_members (organization_id, user_id, role_id, is_active)
select v.org, v.uid, r.id, v.active from (values
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000001'::uuid, 'owner', true),
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000002'::uuid, 'employee', true),
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000003'::uuid, 'admin', true),
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000004'::uuid, 'employee', false),
('30000000-0000-4000-8000-000000000002'::uuid, '20000000-0000-4000-8000-000000000001'::uuid, 'employee', true)
) v(org, uid, role_key, active) join public.roles r on r.key = v.role_key;
insert into public.customers (id, organization_id, name) values
('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Customer A'),
('50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'Customer A2'),
('50000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', 'Customer B');
insert into public.properties (id, organization_id, customer_id, name) values
('60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Property A');
insert into public.orders (id, organization_id, order_number, title, customer_id, currency) values
('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'EDIT-A', 'Original title', '50000000-0000-4000-8000-000000000001', 'CHF');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    (select updated_at from public.orders where id = '40000000-0000-4000-8000-000000000001'),
    '{"title":"New title","description":"","customer_id":"50000000-0000-4000-8000-000000000001","property_id":"60000000-0000-4000-8000-000000000001","contact_name":"Contact","contact_phone":"","contact_email":"","requested_date":"2028-02-29","requested_time":"14:30","priority":"high","agreed_price":"123.45"}'::jsonb,
    array['10000000-0000-4000-8000-000000000002'::uuid])
$$, 'Owner saves the order and assignment atomically');
select is((select title from public.orders where id = '40000000-0000-4000-8000-000000000001'), 'New title', 'Title saved');
select is((select requested_time::text from public.orders where id = '40000000-0000-4000-8000-000000000001'), '14:30:00', 'Requested local time saved');
select is((select currency from public.orders where id = '40000000-0000-4000-8000-000000000001'), 'CHF', 'Currency remains unchanged');
select is((select count(*)::integer from public.order_activities where order_id = '40000000-0000-4000-8000-000000000001' and event_type in ('Auftrag bearbeitet', 'Mitarbeiter zugewiesen')), 2, 'Changes and assignment have real timeline entries');

select throws_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    (select updated_at from public.orders where id = '40000000-0000-4000-8000-000000000001'),
    '{"title":"New title","customer_id":"50000000-0000-4000-8000-000000000002","property_id":"60000000-0000-4000-8000-000000000001","priority":"normal"}'::jsonb,
    array[]::uuid[])
$$, '22023', null, 'Property must belong to selected customer');
select throws_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    (select updated_at from public.orders where id = '40000000-0000-4000-8000-000000000001'),
    '{"title":"New title","customer_id":"50000000-0000-4000-8000-000000000003","priority":"normal"}'::jsonb,
    array[]::uuid[])
$$, '22023', null, 'Cross-tenant customer rejected');
select throws_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    (select updated_at from public.orders where id = '40000000-0000-4000-8000-000000000001'),
    '{"title":"New title","customer_id":"50000000-0000-4000-8000-000000000001","priority":"normal"}'::jsonb,
    array['20000000-0000-4000-8000-000000000001'::uuid])
$$, '22023', null, 'Cross-tenant employee rejected');
select throws_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    (select updated_at from public.orders where id = '40000000-0000-4000-8000-000000000001'),
    '{"title":"New title","customer_id":"50000000-0000-4000-8000-000000000001","priority":"normal"}'::jsonb,
    array['10000000-0000-4000-8000-000000000004'::uuid])
$$, '22023', null, 'Inactive employee cannot be newly assigned');
select throws_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    now() - interval '1 day',
    '{"title":"Stale title","customer_id":"50000000-0000-4000-8000-000000000001","priority":"normal"}'::jsonb,
    array[]::uuid[])
$$, '40001', null, 'Stale edits are rejected');
select is((select title from public.orders where id = '40000000-0000-4000-8000-000000000001'), 'New title', 'Rejected edits did not change the order');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    now(), '{"title":"Employee edit","priority":"normal"}'::jsonb, array[]::uuid[])
$$, '42501', null, 'Assigned employee cannot use manager editor');
select throws_ok($$
  update public.orders set title = 'Direct employee edit' where id = '40000000-0000-4000-8000-000000000001'
$$, '42501', null, 'Assigned employee cannot bypass the editor');
select lives_ok($$
  select public.update_order_status('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'in_progress')
$$, 'Assigned employee retains status workflow');
select is((select count(*)::integer from public.order_status_history where order_id = '40000000-0000-4000-8000-000000000001' and to_status = 'in_progress'), 1, 'Status change is recorded');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select lives_ok($$
  select public.edit_order_details('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    (select updated_at from public.orders where id = '40000000-0000-4000-8000-000000000001'),
    '{"title":"Admin edit","customer_id":"50000000-0000-4000-8000-000000000001","priority":"normal"}'::jsonb,
    array[]::uuid[])
$$, 'Admin can edit and remove an assignment');
select is((select count(*)::integer from public.order_assignments where order_id = '40000000-0000-4000-8000-000000000001'), 0, 'Assignment removed');
select is((select count(*)::integer from public.order_activities where order_id = '40000000-0000-4000-8000-000000000001' and event_type = 'Mitarbeiterzuweisung entfernt'), 1, 'Assignment removal recorded');
select * from finish();
rollback;
