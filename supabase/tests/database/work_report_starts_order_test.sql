begin;

select plan(12);

insert into public.organizations (id, name, slug)
values ('94000000-0000-4000-8000-000000000001', 'Report status test', 'report-status-test');

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('94100000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'report-status@rls-test.invalid', '', now(), now()),
  ('94100000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'report-status-owner@rls-test.invalid', '', now(), now());

insert into public.organization_members (organization_id, user_id, role_id)
select '94000000-0000-4000-8000-000000000001', '94100000-0000-4000-8000-000000000001', id
from public.roles where key = 'employee';
insert into public.organization_members (organization_id, user_id, role_id)
select '94000000-0000-4000-8000-000000000001', '94100000-0000-4000-8000-000000000002', id
from public.roles where key = 'owner';

insert into public.orders (id, organization_id, order_number, title, status) values
  ('94200000-0000-4000-8000-000000000001', '94000000-0000-4000-8000-000000000001', 'REPORT-001', 'New order', 'new'),
  ('94200000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000001', 'REPORT-002', 'Draft order', 'new'),
  ('94200000-0000-4000-8000-000000000003', '94000000-0000-4000-8000-000000000001', 'REPORT-003', 'Completed order', 'completed'),
  ('94200000-0000-4000-8000-000000000004', '94000000-0000-4000-8000-000000000001', 'REPORT-004', 'Unassigned order', 'new'),
  ('94200000-0000-4000-8000-000000000005', '94000000-0000-4000-8000-000000000001', 'REPORT-005', 'Cancelled order', 'cancelled');

insert into public.order_assignments (organization_id, order_id, user_id)
select '94000000-0000-4000-8000-000000000001', id, '94100000-0000-4000-8000-000000000001'
from public.orders where order_number in ('REPORT-001', 'REPORT-002', 'REPORT-003', 'REPORT-005');

set local role authenticated;
select set_config('request.jwt.claim.sub', '94100000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"94100000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.work_reports (id, organization_id, order_id, employee_id, status)
    values ('94300000-0000-4000-8000-000000000001', '94000000-0000-4000-8000-000000000001',
            '94200000-0000-4000-8000-000000000001', '94100000-0000-4000-8000-000000000001', 'submitted')$$,
  'An assigned employee can submit a report');

select is((select status::text from public.orders where order_number = 'REPORT-001'), 'in_progress',
  'A new order starts when its report is submitted');
select is((select count(*)::integer from public.order_status_history where order_id = '94200000-0000-4000-8000-000000000001'
  and from_status = 'new' and to_status = 'in_progress' and changed_by = '94100000-0000-4000-8000-000000000001'), 1,
  'The status change is recorded for the submitting user');
select is((select count(*)::integer from public.order_activities where order_id = '94200000-0000-4000-8000-000000000001'
  and event_type = 'Auftragsstatus geändert'), 1, 'The usual order activity is recorded');

insert into public.work_reports (organization_id, order_id, employee_id, status)
values ('94000000-0000-4000-8000-000000000001', '94200000-0000-4000-8000-000000000001',
        '94100000-0000-4000-8000-000000000001', 'submitted');
select is((select count(*)::integer from public.order_status_history where order_id = '94200000-0000-4000-8000-000000000001'), 1,
  'Further reports do not duplicate the status change');

insert into public.work_reports (id, organization_id, order_id, employee_id, status)
values ('94300000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000001',
        '94200000-0000-4000-8000-000000000002', '94100000-0000-4000-8000-000000000001', 'draft');
select is((select status::text from public.orders where order_number = 'REPORT-002'), 'new',
  'Drafts do not start an order');
select set_config('request.jwt.claim.sub', '94100000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"94100000-0000-4000-8000-000000000002","role":"authenticated"}', true);
update public.work_reports set status = 'submitted' where id = '94300000-0000-4000-8000-000000000002';
select is((select status::text from public.orders where order_number = 'REPORT-002'), 'in_progress',
  'Submitting an existing draft starts the order');

select set_config('request.jwt.claim.sub', '94100000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"94100000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.work_reports (organization_id, order_id, employee_id, status)
values ('94000000-0000-4000-8000-000000000001', '94200000-0000-4000-8000-000000000003',
        '94100000-0000-4000-8000-000000000001', 'submitted');
select is((select status::text from public.orders where order_number = 'REPORT-003'), 'completed',
  'Completed orders are not reopened');
select throws_ok(
  $$insert into public.work_reports (organization_id, order_id, employee_id, status)
    values ('94000000-0000-4000-8000-000000000001', '94200000-0000-4000-8000-000000000005',
            '94100000-0000-4000-8000-000000000001', 'submitted')$$,
  '42501', null, 'Cancelled orders do not accept new reports');

select throws_ok(
  $$insert into public.work_reports (id, organization_id, order_id, employee_id, status)
    values ('94300000-0000-4000-8000-000000000003', '94000000-0000-4000-8000-000000000001',
            '94200000-0000-4000-8000-000000000004', '94100000-0000-4000-8000-000000000001', 'submitted')$$,
  '42501', null, 'Unassigned orders cannot be changed through reports');
select is((select count(*)::integer from public.work_reports where id = '94300000-0000-4000-8000-000000000003'), 0,
  'A rejected submission is rolled back');

reset role;
select is((select status::text from public.orders where order_number = 'REPORT-004'), 'new',
  'The unassigned order remains unchanged');

select * from finish();
rollback;
