begin;

select plan(18);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at) values
  ('a1100000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'report-hardening-admin@rls-test.invalid', '', now(), now()),
  ('a1100000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'report-hardening-owner@rls-test.invalid', '', now(), now()),
  ('a1100000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'report-hardening-employee@rls-test.invalid', '', now(), now());

insert into public.organizations (id, name, slug) values
  ('a1200000-0000-4000-8000-000000000001', 'Report hardening A', 'report-hardening-a'),
  ('a1200000-0000-4000-8000-000000000002', 'Report hardening B', 'report-hardening-b');

insert into public.organization_members (organization_id, user_id, role_id)
select v.org::uuid, v.user_id::uuid, r.id from (values
  ('a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000001', 'admin'),
  ('a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000002', 'owner'),
  ('a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000003', 'employee'),
  ('a1200000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000001', 'employee'),
  ('a1200000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000002', 'employee')
) v(org, user_id, role_key) join public.roles r on r.key = v.role_key;

insert into public.orders (id, organization_id, order_number, title, status, is_archived) values
  ('a1300000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'HARD-1', 'Active', 'new', false),
  ('a1300000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001', 'HARD-2', 'Cancelled', 'cancelled', false),
  ('a1300000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000001', 'HARD-3', 'Archived', 'new', true),
  ('a1300000-0000-4000-8000-000000000004', 'a1200000-0000-4000-8000-000000000002', 'HARD-4', 'Unassigned', 'new', false),
  ('a1300000-0000-4000-8000-000000000005', 'a1200000-0000-4000-8000-000000000001', 'HARD-5', 'Completed', 'completed', false);

insert into public.order_assignments (organization_id, order_id, user_id)
select 'a1200000-0000-4000-8000-000000000001', id, 'a1100000-0000-4000-8000-000000000003'
from public.orders where organization_id = 'a1200000-0000-4000-8000-000000000001';

insert into public.work_reports (id, organization_id, order_id, employee_id, status) values
  ('a1400000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000001', 'draft'),
  ('a1400000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000002', 'draft'),
  ('a1400000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000003', 'draft'),
  ('a1400000-0000-4000-8000-000000000004', 'a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000005', 'a1100000-0000-4000-8000-000000000003', 'submitted');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1100000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"a1100000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$update public.work_reports set organization_id = 'a1200000-0000-4000-8000-000000000002', order_id = 'a1300000-0000-4000-8000-000000000004' where id = 'a1400000-0000-4000-8000-000000000001'$$, '42501', null, 'Admin cannot transfer own report into unassigned order of another tenant');
select throws_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000001', 'submitted')$$, '42501', null, 'Admin cannot submit for cancelled order');

select set_config('request.jwt.claim.sub', 'a1100000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"a1100000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$update public.work_reports set organization_id = 'a1200000-0000-4000-8000-000000000002', order_id = 'a1300000-0000-4000-8000-000000000004' where id = 'a1400000-0000-4000-8000-000000000002'$$, '42501', null, 'Owner cannot transfer own report into another tenant');
select lives_ok($$update public.work_reports set order_id = 'a1300000-0000-4000-8000-000000000005' where id = 'a1400000-0000-4000-8000-000000000002'$$, 'Manager can reassign a report within own organization');
select throws_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000003', 'a1100000-0000-4000-8000-000000000002', 'submitted')$$, '42501', null, 'Owner cannot submit for archived order');

select set_config('request.jwt.claim.sub', 'a1100000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"a1100000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000003', 'draft')$$, '42501', null, 'Employee cannot create draft for cancelled order');
select throws_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000003', 'submitted')$$, '42501', null, 'Employee cannot submit for cancelled order');
select throws_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000003', 'a1100000-0000-4000-8000-000000000003', 'draft')$$, '42501', null, 'Employee cannot create draft for archived order');
select throws_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000003', 'a1100000-0000-4000-8000-000000000003', 'submitted')$$, '42501', null, 'Employee cannot submit for archived order');
select is((select status::text from public.orders where id = 'a1300000-0000-4000-8000-000000000003'), 'new', 'Rejected report cannot start archived order');
select lives_ok($$insert into public.work_reports (organization_id, order_id, employee_id, status) values ('a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000005', 'a1100000-0000-4000-8000-000000000003', 'submitted')$$, 'Employee can submit for completed order');
select is((select status::text from public.orders where id = 'a1300000-0000-4000-8000-000000000005'), 'completed', 'Completed order stays completed');

reset role;
select set_config('request.jwt.claim.sub', 'a1100000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"a1100000-0000-4000-8000-000000000002","role":"authenticated"}', true);
update public.orders set is_archived = true where id = 'a1300000-0000-4000-8000-000000000001';
update public.orders set is_archived = true where id = 'a1300000-0000-4000-8000-000000000005';
set local role authenticated;
select throws_ok($$update public.work_reports set status = 'submitted' where id = 'a1400000-0000-4000-8000-000000000003'$$, '42501', null, 'Manager cannot submit existing draft after order was archived');
select lives_ok($$update public.work_reports set raw_notes = 'updated' where id = 'a1400000-0000-4000-8000-000000000003'$$, 'Historical drafts remain editable after order archive');
select lives_ok($$update public.work_reports set status = 'approved', approved_by = 'a1100000-0000-4000-8000-000000000002', approved_at = now() where id = 'a1400000-0000-4000-8000-000000000004' and status = 'submitted'$$, 'Manager can approve an existing submission after order archive');
select is((select status::text from public.work_reports where id = 'a1400000-0000-4000-8000-000000000004'), 'approved', 'The existing submission was approved');
select is((select status::text from public.orders where id = 'a1300000-0000-4000-8000-000000000001'), 'new', 'Archiving and editing do not start an order');
reset role;
update public.orders set is_archived = false, status = 'cancelled' where id = 'a1300000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$update public.work_reports set status = 'submitted' where id = 'a1400000-0000-4000-8000-000000000003'$$, '42501', null, 'Manager cannot submit existing draft after order was cancelled');

select * from finish();
rollback;
