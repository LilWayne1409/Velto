begin;

select plan(108);

-- RLS may hide an UPDATE/DELETE target or reject the new row. Both deny the mutation.
create function pg_temp.mutation_denied(statement text)
returns boolean language plpgsql as $$
declare affected bigint;
begin
  execute statement;
  get diagnostics affected = row_count;
  return affected = 0;
exception when insufficient_privilege then
  return true;
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select v.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', v.email, '', now(), now(), now()
from (values
  ('e1000000-0000-4000-8000-000000000001', 'security-owner-a@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000002', 'security-admin-a@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000003', 'security-employee-a@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000004', 'security-inactive-a@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000005', 'security-employee2-a@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000006', 'security-new-member@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000007', 'security-invitee@rls-test.invalid'),
  ('e1000000-0000-4000-8000-000000000008', 'security-new-owner@rls-test.invalid'),
  ('e2000000-0000-4000-8000-000000000001', 'security-owner-b@rls-test.invalid'),
  ('e2000000-0000-4000-8000-000000000002', 'security-employee-b@rls-test.invalid')
) v(id, email);

insert into public.organizations (id, name, slug) values
  ('e3000000-0000-4000-8000-000000000001', 'Security regression A', 'security-regression-a'),
  ('e3000000-0000-4000-8000-000000000002', 'Security regression B', 'security-regression-b');

insert into public.organization_members (organization_id, user_id, role_id, is_active)
select v.org::uuid, v.user_id::uuid, r.id, v.active
from (values
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'owner', true),
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000002', 'admin', true),
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003', 'employee', true),
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 'employee', false),
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000005', 'employee', true),
  ('e3000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000001', 'owner', true),
  ('e3000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000002', 'employee', true),
  ('e3000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000003', 'employee', false)
) v(org, user_id, role_key, active)
join public.roles r on r.key = v.role_key;

insert into public.orders (id, organization_id, order_number, title) values
  ('e4000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'SEC-A1', 'Assigned'),
  ('e4000000-0000-4000-8000-000000000002', 'e3000000-0000-4000-8000-000000000001', 'SEC-A2', 'Unassigned'),
  ('e4000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000001', 'SEC-A3', 'Also assigned'),
  ('e4000000-0000-4000-8000-000000000004', 'e3000000-0000-4000-8000-000000000002', 'SEC-B1', 'Other tenant');

insert into public.order_assignments (organization_id, order_id, user_id) values
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003'),
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000005'),
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000003', 'e1000000-0000-4000-8000-000000000003'),
  ('e3000000-0000-4000-8000-000000000002', 'e4000000-0000-4000-8000-000000000004', 'e2000000-0000-4000-8000-000000000002');

update public.organization_members set is_active = true
where user_id = 'e1000000-0000-4000-8000-000000000004';
insert into public.order_assignments (organization_id, order_id, user_id)
values ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004');
update public.organization_members set is_active = false
where user_id = 'e1000000-0000-4000-8000-000000000004';

insert into public.work_reports (id, organization_id, order_id, employee_id, status, raw_notes) values
  ('e5000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003', 'draft', 'original'),
  ('e5000000-0000-4000-8000-000000000002', 'e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 'draft', 'inactive original'),
  ('e5000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000002', 'e4000000-0000-4000-8000-000000000004', 'e2000000-0000-4000-8000-000000000002', 'draft', 'foreign');

insert into public.order_activities (organization_id, order_id, event_type, metadata) values
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'security-fixture', '{"price":100}'),
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000002', 'security-fixture', '{"price":200}'),
  ('e3000000-0000-4000-8000-000000000002', 'e4000000-0000-4000-8000-000000000004', 'security-fixture', '{"price":300}');
insert into public.order_status_history (organization_id, order_id, from_status, to_status) values
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'new', 'in_progress'),
  ('e3000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000002', 'new', 'in_progress'),
  ('e3000000-0000-4000-8000-000000000002', 'e4000000-0000-4000-8000-000000000004', 'new', 'in_progress');
insert into public.notifications (id, organization_id, user_id, type, title) values
  ('e6000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003', 'security-fixture', 'Active'),
  ('e6000000-0000-4000-8000-000000000002', 'e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 'security-fixture', 'Inactive'),
  ('e6000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000002', 'security-fixture', 'Foreign'),
  ('e6000000-0000-4000-8000-000000000004', 'e3000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000003', 'security-fixture', 'Inactive in B');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

select ok(pg_temp.mutation_denied($$update public.organization_members set role_id = (select id from public.roles where key = 'owner') where user_id = 'e1000000-0000-4000-8000-000000000002'$$), 'Admin cannot promote self to owner');
select ok(pg_temp.mutation_denied($$update public.organization_members set role_id = (select id from public.roles where key = 'admin') where user_id = 'e1000000-0000-4000-8000-000000000003'$$), 'Admin cannot promote an employee to admin');
select ok(pg_temp.mutation_denied($$update public.organization_members set is_active = false where user_id = 'e1000000-0000-4000-8000-000000000001'$$), 'Admin cannot deactivate owner');
select ok(pg_temp.mutation_denied($$delete from public.organization_members where user_id = 'e1000000-0000-4000-8000-000000000001'$$), 'Admin cannot delete owner');
select ok(pg_temp.mutation_denied($$delete from public.organization_members where user_id = 'e1000000-0000-4000-8000-000000000002'$$), 'Admin cannot delete an admin');
select ok(pg_temp.mutation_denied($$insert into public.organization_members (organization_id,user_id,role_id) select 'e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000006',id from public.roles where key = 'owner'$$), 'Admin cannot insert an owner');
select ok(pg_temp.mutation_denied($$insert into public.organization_members (organization_id,user_id,role_id) select 'e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000006',id from public.roles where key = 'admin'$$), 'Admin cannot insert an admin');
select lives_ok($$insert into public.organization_members (organization_id,user_id,role_id) select 'e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000006',id from public.roles where key = 'employee'$$, 'Admin can add an employee');
select results_eq($$with changed as (update public.organization_members set display_name = 'managed employee' where user_id = 'e1000000-0000-4000-8000-000000000006' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Admin can update an employee');
select results_eq($$with changed as (update public.organization_members set is_active = true where user_id = 'e1000000-0000-4000-8000-000000000004' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Admin can reactivate an employee');
select results_eq($$with changed as (update public.organization_members set is_active = false where user_id = 'e1000000-0000-4000-8000-000000000004' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Admin can deactivate an employee');
select results_eq($$with changed as (delete from public.organization_members where user_id = 'e1000000-0000-4000-8000-000000000006' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Admin can delete an employee');
select ok(pg_temp.mutation_denied($$update public.organization_members set is_active = false where user_id = 'e2000000-0000-4000-8000-000000000002'$$), 'Admin cannot manage another organization');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000002'), 1, 'Admin sees activities for an unassigned order in own organization');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000002'), 1, 'Admin sees history for an unassigned order in own organization');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status,approved_by) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','approved','e1000000-0000-4000-8000-000000000001')$$), 'Manager cannot bypass safe report insert state');

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select results_eq($$with changed as (update public.organization_members set display_name = 'managed admin' where user_id = 'e1000000-0000-4000-8000-000000000002' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Owner can manage an admin');
select results_eq($$with changed as (update public.organization_members set role_id = (select id from public.roles where key = 'admin') where user_id = 'e1000000-0000-4000-8000-000000000005' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Owner can promote an employee');
select results_eq($$with changed as (update public.organization_members set role_id = (select id from public.roles where key = 'employee') where user_id = 'e1000000-0000-4000-8000-000000000005' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Owner can restore employee role');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000002'), 1, 'Owner sees unassigned order activities');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000002'), 1, 'Owner sees unassigned order history');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000004'), 0, 'Owner cannot see foreign activities');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000004'), 0, 'Owner cannot see foreign history');

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is(auth.uid(), 'e1000000-0000-4000-8000-000000000003'::uuid, 'Authenticated identity remains available');
select is((select count(*)::integer from public.organization_members where user_id = auth.uid() and is_active), 1, 'Active user can load own membership at sign-in');
select is((select count(*)::integer from public.orders where id = 'e4000000-0000-4000-8000-000000000001'), 1, 'Employee sees assigned order');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000001'), 1, 'Employee sees assigned order activity');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000001'), 1, 'Employee sees assigned order history');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000002'), 0, 'Employee cannot read unassigned order activity by ID');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000002'), 0, 'Employee cannot read unassigned order history by ID');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000004'), 0, 'Employee cannot read foreign order activity');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000004'), 0, 'Employee cannot read foreign order history');
select is((select count(*)::integer from public.work_reports where id = 'e5000000-0000-4000-8000-000000000003'), 0, 'Employee cannot read foreign report');
select is((select count(*)::integer from public.notifications where id = 'e6000000-0000-4000-8000-000000000001'), 1, 'Active employee reads own notification');
select is((select count(*)::integer from public.notifications where id = 'e6000000-0000-4000-8000-000000000003'), 0, 'Employee cannot read foreign notification');
select is((select count(*)::integer from public.notifications where id = 'e6000000-0000-4000-8000-000000000004'), 0, 'Membership active in A does not expose own notification in B');
select results_eq($$with changed as (update public.notifications set read_at = now() where id = 'e6000000-0000-4000-8000-000000000001' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Active employee marks own notification read');
select ok(pg_temp.mutation_denied($$update public.notifications set read_at = now() where id = 'e6000000-0000-4000-8000-000000000003'$$), 'Employee cannot update foreign notification');
select ok(pg_temp.mutation_denied($$update public.notifications set read_at = now() where id = 'e6000000-0000-4000-8000-000000000004'$$), 'Membership active in A does not allow updating own notification in B');

select lives_ok($$insert into public.work_reports (id,organization_id,order_id,employee_id,status) values ('e5000000-0000-4000-8000-000000000004','e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003','draft')$$, 'Employee can create a draft for an assigned order');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status,approved_by) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','approved','e1000000-0000-4000-8000-000000000001')$$), 'Employee cannot insert a forged approved report');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status,approved_by) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','draft','e1000000-0000-4000-8000-000000000001')$$), 'Draft cannot contain approved_by');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status,approved_at) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','draft',now())$$), 'Draft cannot contain approved_at');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status,approved_by) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','submitted','e1000000-0000-4000-8000-000000000001')$$), 'Submitted report cannot contain approved_by');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status,approved_at) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','submitted',now())$$), 'Submitted report cannot contain approved_at');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000003','draft')$$), 'Employee cannot create draft for unassigned order');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000003','submitted')$$), 'Employee cannot submit for unassigned order');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status) values ('e3000000-0000-4000-8000-000000000002','e4000000-0000-4000-8000-000000000004','e1000000-0000-4000-8000-000000000003','draft')$$), 'Employee cannot insert in foreign organization');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000005','draft')$$), 'Employee cannot insert a report for another author');
select results_eq($$with changed as (update public.work_reports set raw_notes = 'legitimate edit' where id = 'e5000000-0000-4000-8000-000000000001' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Author can edit draft content');
select ok(pg_temp.mutation_denied($$update public.work_reports set id = 'e5000000-0000-4000-8000-000000000099' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot change report ID');
select ok(pg_temp.mutation_denied($$update public.work_reports set organization_id = 'e3000000-0000-4000-8000-000000000002' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot change organization ID');
select ok(pg_temp.mutation_denied($$update public.work_reports set employee_id = 'e1000000-0000-4000-8000-000000000005' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot change author ID');
select ok(pg_temp.mutation_denied($$update public.work_reports set order_id = 'e4000000-0000-4000-8000-000000000003' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot change order even to another assigned order');
select ok(pg_temp.mutation_denied($$update public.work_reports set status = 'submitted' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot directly change status');
select ok(pg_temp.mutation_denied($$update public.work_reports set status = 'approved' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot directly approve draft');
select ok(pg_temp.mutation_denied($$update public.work_reports set approved_by = 'e1000000-0000-4000-8000-000000000001' where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot forge approver');
select ok(pg_temp.mutation_denied($$update public.work_reports set approved_at = now() where id = 'e5000000-0000-4000-8000-000000000001'$$), 'Author cannot forge approval time');
select lives_ok($$select public.update_work_report_times('e3000000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-000000000001','2026-01-01 08:00+00','2026-01-01 09:00+00')$$, 'Author can use the existing time update workflow');
select lives_ok($$insert into public.work_reports (id,organization_id,order_id,employee_id,status) values ('e5000000-0000-4000-8000-000000000005','e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','submitted')$$, 'Employee can create a submitted report');
select lives_ok($$select public.update_work_report_times('e3000000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-000000000005','2026-01-01 08:00+00','2026-01-01 09:00+00')$$, 'Author can update times of a submitted report');
select is((select status::text from public.orders where id = 'e4000000-0000-4000-8000-000000000001'), 'in_progress', 'Submitted report starts the assigned order');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000001' and changed_by = auth.uid() and from_status = 'new' and to_status = 'in_progress'), 1, 'Submission records status history');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000001' and event_type = 'Auftragsstatus geändert'), 1, 'Submission records an activity');
select ok(pg_temp.mutation_denied($$update public.work_reports set raw_notes = 'late edit' where id = 'e5000000-0000-4000-8000-000000000005'$$), 'Author cannot directly edit submitted report');

set local role service_role;
select lives_ok($$select public.save_work_report_media('e7000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000003','photo','test.jpg','image/jpeg',1,repeat('a',64),null,null)$$, 'Service can save media for the active report author');
select lives_ok($$select public.remove_work_report_media('e3000000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-000000000005','e7000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003')$$, 'Service can remove media for the active report author');
select throws_ok($$select public.save_work_report_media('e7000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000004','photo','test.jpg','image/jpeg',1,repeat('b',64),null,null)$$, '42501', null, 'Service rejects media for an inactive author');
set local role authenticated;

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*)::integer from public.notifications where user_id = auth.uid() and type = 'order_status' and entity_id = 'e4000000-0000-4000-8000-000000000001'), 1, 'Submission status change notifies another active assignee');

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.notifications where user_id = auth.uid() and type = 'work_report_submitted' and entity_id = 'e5000000-0000-4000-8000-000000000005'), 1, 'Submitted report notifies owner');
select results_eq($$with changed as (update public.work_reports set status = 'submitted' where id = 'e5000000-0000-4000-8000-000000000004' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Owner can submit an existing draft');
select is((select status::text from public.orders where id = 'e4000000-0000-4000-8000-000000000003'), 'in_progress', 'Manager submission starts order');
select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$insert into public.work_reports (id,organization_id,order_id,employee_id,status) values ('e5000000-0000-4000-8000-000000000006','e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','submitted')$$, 'Admin can submit an own report for an unassigned order');
select results_eq($$with changed as (update public.work_reports set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = 'e5000000-0000-4000-8000-000000000004' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Admin can approve a submitted report');
select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select results_eq($$with changed as (update public.work_reports set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = 'e5000000-0000-4000-8000-000000000005' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Owner can approve a submitted report');
select results_eq($$with changed as (delete from public.order_assignments where order_id = 'e4000000-0000-4000-8000-000000000001' and user_id = 'e1000000-0000-4000-8000-000000000003' returning id) select count(*)::integer from changed$$, $$values (1)$$, 'Owner can revoke assignment');

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.notifications where user_id = auth.uid() and type = 'work_report_approved' and entity_id = 'e5000000-0000-4000-8000-000000000005'), 1, 'Approval notifies active author');
select is((select count(*)::integer from public.orders where id = 'e4000000-0000-4000-8000-000000000001'), 0, 'Revoked assignment hides order');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000001'), 0, 'Revoked assignment hides activities');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000001'), 0, 'Revoked assignment hides history');
select is((select count(*)::integer from public.work_reports where id = 'e5000000-0000-4000-8000-000000000001'), 1, 'Active author retains report visibility after assignment removal');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','draft')$$), 'Revoked assignment prevents new reports');

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is(auth.uid(), 'e1000000-0000-4000-8000-000000000004'::uuid, 'Deactivation does not invalidate authenticated identity');
select is((select count(*)::integer from public.organization_members where user_id = auth.uid()), 0, 'Inactive own membership is not visible');
select is((select count(*)::integer from public.work_reports where id = 'e5000000-0000-4000-8000-000000000002'), 0, 'Inactive author cannot read own report');
select ok(pg_temp.mutation_denied($$update public.work_reports set raw_notes = 'unauthorized' where id = 'e5000000-0000-4000-8000-000000000002'$$), 'Inactive author cannot update own draft');
select throws_ok($$select public.update_work_report_times('e3000000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-000000000002','2026-01-01 08:00+00',null)$$, '42501', null, 'Inactive author cannot update report times through the RPC');
select ok(pg_temp.mutation_denied($$insert into public.work_reports (organization_id,order_id,employee_id,status) values ('e3000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000004','draft')$$), 'Inactive author cannot create a report');
select is((select count(*)::integer from public.notifications where id = 'e6000000-0000-4000-8000-000000000002'), 0, 'Inactive user cannot read own notification');
select ok(pg_temp.mutation_denied($$update public.notifications set read_at = now() where id = 'e6000000-0000-4000-8000-000000000002'$$), 'Inactive user cannot update own notification');
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000001'), 0, 'Inactive user cannot see activities');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000001'), 0, 'Inactive user cannot see history');
select is((select count(*)::integer from public.orders where id = 'e4000000-0000-4000-8000-000000000001'), 0, 'Inactive user cannot see order despite a stale assignment');

reset role;
select is((select raw_notes from public.work_reports where id = 'e5000000-0000-4000-8000-000000000002'), 'inactive original', 'Denied inactive update did not persist');
select is((select read_at from public.notifications where id = 'e6000000-0000-4000-8000-000000000002'), null::timestamptz, 'Denied inactive notification update did not persist');
select is((select r.key from public.organization_members m join public.roles r on r.id = m.role_id where m.user_id = 'e1000000-0000-4000-8000-000000000002'), 'admin', 'Admin escalation did not persist');
select is((select raw_notes from public.work_reports where id = 'e5000000-0000-4000-8000-000000000001'), 'legitimate edit', 'Denied report mutations did not replace legitimate content');
select is((select order_id from public.work_reports where id = 'e5000000-0000-4000-8000-000000000001'), 'e4000000-0000-4000-8000-000000000001'::uuid, 'Denied order reassignment did not persist');
select is((select status::text from public.work_reports where id = 'e5000000-0000-4000-8000-000000000001'), 'draft', 'Denied status changes did not persist');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.order_activities where order_id = 'e4000000-0000-4000-8000-000000000004'), 1, 'Employee B sees activity for their assigned order');
select is((select count(*)::integer from public.order_status_history where order_id = 'e4000000-0000-4000-8000-000000000004'), 1, 'Employee B sees history for their assigned order');
select is((select count(*)::integer from public.work_reports where id = 'e5000000-0000-4000-8000-000000000003'), 1, 'Employee B sees their own report');
select is((select count(*)::integer from public.work_reports where id = 'e5000000-0000-4000-8000-000000000001'), 0, 'Employee B cannot see report in A');
reset role;

-- Invitation acceptance and initial organization creation run as authenticated users,
-- through the existing SECURITY DEFINER entry points rather than direct membership inserts.
insert into public.employee_invitations (organization_id, email, display_name, token_hash, created_by)
values ('e3000000-0000-4000-8000-000000000001', 'security-invitee@rls-test.invalid',
        'Invited employee', '25134a78938330df869d04d328f402cbae0342b32c29a4d82d2dbef3133e8d6c',
        'e1000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000007', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000007","role":"authenticated"}', true);
select is(public.accept_employee_invitation('security-invitation-token-1234567890'), 'e3000000-0000-4000-8000-000000000001'::uuid, 'Invited user can accept invitation');
select is((select r.key from public.organization_members m join public.roles r on r.id = m.role_id where m.user_id = auth.uid() and m.is_active), 'employee', 'Accepted invitation creates active employee membership');
select throws_ok($$select public.accept_employee_invitation('security-invitation-token-1234567890')$$, 'P0001', null, 'Invitation cannot be accepted twice');

select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
select lives_ok($$select public.create_initial_organization('Security onboarding', 'security-onboarding-regression', 'New owner')$$, 'New authenticated user can create initial organization');
select is((select r.key from public.organization_members m join public.roles r on r.id = m.role_id where m.user_id = auth.uid() and m.is_active), 'owner', 'Initial organization creates active owner membership');

select * from finish();
rollback;
