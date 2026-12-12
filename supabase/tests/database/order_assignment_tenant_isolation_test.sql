begin;

select plan(12);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'owner-a@rls-test.invalid', '', now(), now(), now()),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin-a@rls-test.invalid', '', now(), now(), now()),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'employee-a@rls-test.invalid', '', now(), now(), now()),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'inactive-employee-a@rls-test.invalid', '', now(), now(), now()),
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'owner-b@rls-test.invalid', '', now(), now(), now()),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin-b@rls-test.invalid', '', now(), now(), now()),
  ('20000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'employee-b@rls-test.invalid', '', now(), now(), now());

insert into public.organizations (id, name, slug) values
  ('30000000-0000-4000-8000-000000000001', 'RLS Test A', 'rls-test-a'),
  ('30000000-0000-4000-8000-000000000002', 'RLS Test B', 'rls-test-b');

insert into public.organization_members (organization_id, user_id, role_id, is_active)
select v.organization_id, v.user_id, r.id, v.is_active
from (values
  ('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000001'::uuid, 'owner', true),
  ('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000002'::uuid, 'admin', true),
  ('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000003'::uuid, 'employee', true),
  ('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000004'::uuid, 'employee', false),
  ('30000000-0000-4000-8000-000000000002'::uuid, '20000000-0000-4000-8000-000000000001'::uuid, 'owner', true),
  ('30000000-0000-4000-8000-000000000002'::uuid, '20000000-0000-4000-8000-000000000002'::uuid, 'admin', true),
  ('30000000-0000-4000-8000-000000000002'::uuid, '20000000-0000-4000-8000-000000000003'::uuid, 'employee', true)
) as v(organization_id, user_id, role_key, is_active)
join public.roles r on r.key = v.role_key;

insert into public.orders (id, organization_id, order_number, title) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'RLS-A-1', 'Test Order A'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'RLS-B-1', 'Test Order B');

select ok(
  has_table_privilege('authenticated', 'public.order_assignments', 'UPDATE'),
  'authenticated role has UPDATE privilege for the RLS update test'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select lives_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('30000000-0000-4000-8000-000000000001',
            '40000000-0000-4000-8000-000000000001',
            '10000000-0000-4000-8000-000000000003')$$,
  'Owner A can assign an active employee to an order in A'
);

select throws_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('30000000-0000-4000-8000-000000000001',
            '40000000-0000-4000-8000-000000000001',
            '10000000-0000-4000-8000-000000000004')$$,
  '42501',
  null,
  'Owner A cannot assign an inactive employee in A'
);

select throws_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('30000000-0000-4000-8000-000000000001',
            '40000000-0000-4000-8000-000000000002',
            '10000000-0000-4000-8000-000000000003')$$,
  '23503',
  null,
  'Owner A cannot create an assignment linking A to an order in B'
);

select throws_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('30000000-0000-4000-8000-000000000001',
            '40000000-0000-4000-8000-000000000001',
            '20000000-0000-4000-8000-000000000003')$$,
  '42501',
  null,
  'Owner A cannot assign an employee from B to an order in A'
);

select throws_ok(
  $$update public.order_assignments
    set user_id = '10000000-0000-4000-8000-000000000004'
    where organization_id = '30000000-0000-4000-8000-000000000001'
      and order_id = '40000000-0000-4000-8000-000000000001'
      and user_id = '10000000-0000-4000-8000-000000000003'$$,
  '42501',
  null,
  'Owner A cannot update an existing assignment to an inactive employee'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer from public.orders
   where id = '40000000-0000-4000-8000-000000000001'),
  1,
  'Employee A can read their assigned order in A'
);

select is(
  (select count(*)::integer from public.orders
   where id = '40000000-0000-4000-8000-000000000002'),
  0,
  'Employee A cannot read an order in B'
);

update public.orders
set status = 'in_progress'
where id = '40000000-0000-4000-8000-000000000001';

select is(
  (select count(*)::integer
   from public.orders
   where id = '40000000-0000-4000-8000-000000000001'
     and status = 'in_progress'),
  1,
  'Employee A can change the status of their assigned order in A'
);

select throws_ok(
  $$update public.orders
    set title = 'Unauthorized change'
    where id = '40000000-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'Employee A cannot edit manager-only order details'
);

select results_eq(
  $$with updated as (
    update public.orders set status = 'in_progress'
    where id = '40000000-0000-4000-8000-000000000002'
    returning id
  ) select count(*)::integer from updated$$,
  $$values (0)$$,
  'Employee A cannot change an order belonging to B'
);

select throws_ok(
  $$update public.orders
    set organization_id = '30000000-0000-4000-8000-000000000002'
    where id = '40000000-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'Employee A cannot move an assigned order across organizations'
);

select * from finish();
rollback;
