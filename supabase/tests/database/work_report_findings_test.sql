begin;

select plan(4);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values (
  'b1000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'report-findings@invalid.test', '', now(), now(), now()
);

insert into public.organizations (id, name, slug)
values ('b2000000-0000-4000-8000-000000000001', 'Report Test', 'report-findings-test');

insert into public.organization_members (organization_id, user_id, role_id)
select 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', id
from public.roles where key = 'employee';

insert into public.orders (id, organization_id, order_number, title)
values ('b3000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'FINDINGS-1', 'Report test');

insert into public.work_reports (id, organization_id, order_id, employee_id, raw_notes)
values (
  'b4000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-000000000001',
  'b3000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001', 'Existing notes'
);

select is(
  (select findings from public.work_reports where id = 'b4000000-0000-4000-8000-000000000001'),
  null::text, 'legacy reports do not acquire findings'
);
select is(
  (select raw_notes from public.work_reports where id = 'b4000000-0000-4000-8000-000000000001'),
  'Existing notes', 'legacy raw notes remain unchanged'
);
select lives_ok(
  $$update public.work_reports set findings = repeat('x', 5000)
    where id = 'b4000000-0000-4000-8000-000000000001'$$,
  'findings allow 5000 characters'
);
select throws_ok(
  $$update public.work_reports set findings = repeat('x', 5001)
    where id = 'b4000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'findings reject more than 5000 characters'
);

select * from finish();
rollback;
