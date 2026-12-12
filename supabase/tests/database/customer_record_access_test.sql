begin;

select no_plan();

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a1000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'customer-test-owner-a@invalid.test', '', now(), now(), now()),
  ('a1000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'customer-test-admin-a@invalid.test', '', now(), now(), now()),
  ('a1000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'customer-test-employee-a@invalid.test', '', now(), now(), now()),
  ('a1000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'customer-test-employee-a2@invalid.test', '', now(), now(), now()),
  ('a1000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'customer-test-inactive-a@invalid.test', '', now(), now(), now()),
  ('a1000000-0000-4000-8000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'customer-test-owner-b@invalid.test', '', now(), now(), now());

insert into public.organizations (id, name, slug) values
  ('a2000000-0000-4000-8000-000000000001', 'Customer Test A', 'customer-record-test-a'),
  ('a2000000-0000-4000-8000-000000000002', 'Customer Test B', 'customer-record-test-b');

insert into public.organization_members (organization_id, user_id, role_id, is_active)
select v.organization_id, v.user_id, r.id, v.is_active
from (values
  ('a2000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 'owner', true),
  ('a2000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000002'::uuid, 'admin', true),
  ('a2000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'employee', true),
  ('a2000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'employee', true),
  ('a2000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'owner', false),
  ('a2000000-0000-4000-8000-000000000002'::uuid, 'a1000000-0000-4000-8000-000000000006'::uuid, 'owner', true)
) as v(organization_id, user_id, role_key, is_active)
join public.roles r on r.key = v.role_key;

insert into public.customers (id, organization_id, name) values
  ('a3000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Customer A'),
  ('a3000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'Other customer A'),
  ('a3000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000002', 'Customer B');

insert into public.orders (id, organization_id, customer_id, order_number, title) values
  ('a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'CR-A1', 'Assigned'),
  ('a4000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'CR-A2', 'No longer assigned'),
  ('a4000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000002', 'CR-A3', 'Other customer'),
  ('a4000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000003', 'CR-B1', 'Other tenant');

insert into public.order_assignments (organization_id, order_id, user_id) values
  ('a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003'),
  ('a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003');

insert into public.work_reports (id, organization_id, order_id, employee_id) values
  ('a5000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003'),
  ('a5000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003'),
  ('a5000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000004'),
  ('a5000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003'),
  ('a5000000-0000-4000-8000-000000000005', 'a2000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000006');

insert into public.emails (id, organization_id, provider, provider_message_id, from_address, received_at, customer_id, order_id)
values
  ('a6000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'test', 'customer-record-access', 'sender@invalid.test', now(), 'a3000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001'),
  ('a6000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002', 'test', 'customer-record-access', 'sender@invalid.test', now(), 'a3000000-0000-4000-8000-000000000003', 'a4000000-0000-4000-8000-000000000004');

insert into public.properties (id, organization_id, customer_id, name) values
  ('a7000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'Property A'),
  ('a7000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000003', 'Property B');
insert into public.invoices (id, organization_id, order_id, customer_id, invoice_number, invoice_date, gross_amount) values
  ('a8000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'INV-A', current_date, 10),
  ('a8000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000004', 'a3000000-0000-4000-8000-000000000003', 'INV-B', current_date, 20);
insert into public.documents (id, organization_id, customer_id, filename, storage_path) values
  ('a9000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'a.pdf', 'a2000000-0000-4000-8000-000000000001/customer-a.pdf'),
  ('a9000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000003', 'b.pdf', 'a2000000-0000-4000-8000-000000000002/customer-b.pdf');
insert into public.work_report_media (id, organization_id, report_id, order_id, uploaded_by, kind, filename, mime_type, byte_size, sha256, storage_path) values
  ('aa000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'photo', 'a.jpg', 'image/jpeg', 1, repeat('a',64), 'a2000000-0000-4000-8000-000000000001/a.jpg'),
  ('aa000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000005', 'a4000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000006', 'photo', 'b.jpg', 'image/jpeg', 1, repeat('b',64), 'a2000000-0000-4000-8000-000000000002/b.jpg');

insert into public.email_attachments (organization_id, email_id, filename, mime_type, byte_size, storage_path, scan_status) values
  ('a2000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'clean.txt', 'text/plain', 1, 'a2000000-0000-4000-8000-000000000001/clean.txt', 'clean'),
  ('a2000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'pending.txt', 'text/plain', 1, 'a2000000-0000-4000-8000-000000000001/pending.txt', 'pending'),
  ('a2000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002', 'foreign.txt', 'text/plain', 1, 'a2000000-0000-4000-8000-000000000002/foreign.txt', 'clean');

insert into storage.objects (bucket_id, name) values
  ('velto-documents', 'a2000000-0000-4000-8000-000000000001/customer-a.pdf'),
  ('velto-documents', 'a2000000-0000-4000-8000-000000000002/customer-b.pdf'),
  ('velto-documents', 'not-a-uuid/invalid.pdf'),
  ('velto-work-report-media', 'a2000000-0000-4000-8000-000000000002/b.jpg'),
  ('velto-email-attachments', 'a2000000-0000-4000-8000-000000000001/clean.txt'),
  ('velto-email-attachments', 'a2000000-0000-4000-8000-000000000001/pending.txt'),
  ('velto-email-attachments', 'a2000000-0000-4000-8000-000000000002/foreign.txt');

select is((select public from storage.buckets where id = 'velto-documents'), false, 'document bucket is private');

-- Verify that another permissive policy cannot reopen document reads.
create policy "test permissive customer document reads"
on storage.objects for select to public
using (bucket_id = 'velto-documents');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.organization_members where user_id = 'a1000000-0000-4000-8000-000000000001'), 1, 'owner A sees own membership');
select is((select count(*)::integer from public.organization_members where user_id = 'a1000000-0000-4000-8000-000000000006'), 0, 'owner A cannot see membership B');
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-work-report-media' and name = 'a2000000-0000-4000-8000-000000000002/b.jpg'), 0, 'owner A cannot read foreign report photo by storage path');
select is((select count(*)::integer from public.email_attachments where storage_path = 'a2000000-0000-4000-8000-000000000002/foreign.txt'), 0, 'owner A cannot read foreign attachment metadata');
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-email-attachments' and name = 'a2000000-0000-4000-8000-000000000002/foreign.txt'), 0, 'owner A cannot read foreign attachment by storage path');
select throws_ok($$update public.documents set filename = 'modified' where id = 'a9000000-0000-4000-8000-000000000002'$$, '42501', null, 'authenticated users cannot directly update document metadata');
select throws_ok($$update public.work_report_media set filename = 'modified' where id = 'aa000000-0000-4000-8000-000000000002'$$, '42501', null, 'authenticated users cannot directly update report media');
select results_eq(format('select count(*)::integer from public.%I where id = %L', table_name, own_id),
  'values (1)', 'owner A reads own ' || table_name)
from (values
  ('organizations','a2000000-0000-4000-8000-000000000001'),
  ('properties','a7000000-0000-4000-8000-000000000001'),
  ('orders','a4000000-0000-4000-8000-000000000001'),
  ('work_reports','a5000000-0000-4000-8000-000000000001'),
  ('invoices','a8000000-0000-4000-8000-000000000001'),
  ('emails','a6000000-0000-4000-8000-000000000001'),
  ('documents','a9000000-0000-4000-8000-000000000001'),
  ('work_report_media','aa000000-0000-4000-8000-000000000001')
) as t(table_name, own_id);
select results_eq(format('select count(*)::integer from public.%I where id = %L', table_name, foreign_id),
  'values (0)', 'owner A cannot read foreign ' || table_name || ' by ID')
from (values
  ('organizations','a2000000-0000-4000-8000-000000000002'),
  ('properties','a7000000-0000-4000-8000-000000000002'),
  ('orders','a4000000-0000-4000-8000-000000000004'),
  ('work_reports','a5000000-0000-4000-8000-000000000005'),
  ('invoices','a8000000-0000-4000-8000-000000000002'),
  ('emails','a6000000-0000-4000-8000-000000000002'),
  ('documents','a9000000-0000-4000-8000-000000000002'),
  ('work_report_media','aa000000-0000-4000-8000-000000000002')
) as t(table_name, foreign_id);
select results_eq(format('with changed as (update public.%I set %I = %L where id = %L returning id) select count(*)::integer from changed', table_name, column_name, value, foreign_id),
  'values (0)', 'owner A cannot update foreign ' || table_name)
from (values
  ('organizations','name','modified','a2000000-0000-4000-8000-000000000002'),
  ('customers','name','modified','a3000000-0000-4000-8000-000000000003'),
  ('properties','name','modified','a7000000-0000-4000-8000-000000000002'),
  ('work_reports','findings','modified','a5000000-0000-4000-8000-000000000005'),
  ('invoices','notes','modified','a8000000-0000-4000-8000-000000000002'),
  ('emails','subject','modified','a6000000-0000-4000-8000-000000000002')
) as t(table_name, column_name, value, foreign_id);
select is((select count(*)::integer from public.customers where id = 'a3000000-0000-4000-8000-000000000001'), 1,
  'owner A can read its own customer');
select is((select count(*)::integer from public.customers where id = 'a3000000-0000-4000-8000-000000000003'), 0,
  'owner A cannot read customer B by its ID');
select results_eq(
  $$with changed as (
    update public.orders set status = 'in_progress'
    where id = 'a4000000-0000-4000-8000-000000000004' returning id
  ) select count(*)::integer from changed$$,
  $$values (0)$$,
  'owner A cannot update order B by its ID'
);
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-documents'), 1, 'owner reads only their organization, ignoring malformed paths');
select is(
  (select count(*)::integer from public.work_reports r
   join public.orders o on o.organization_id = r.organization_id and o.id = r.order_id
   where r.organization_id = 'a2000000-0000-4000-8000-000000000001'
     and o.customer_id = 'a3000000-0000-4000-8000-000000000001'),
  3, 'owner sees all customer reports for their organization'
);
select is(
  (select count(*)::integer from public.work_reports r
   join public.orders o on o.organization_id = r.organization_id and o.id = r.order_id
   where r.organization_id = 'a2000000-0000-4000-8000-000000000002'
     and o.customer_id = 'a3000000-0000-4000-8000-000000000003'),
  0, 'owner cannot read another organization customer reports'
);

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-documents'), 1, 'admin reads only their organization');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-documents'), 0, 'employee cannot read any document by known path');
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-email-attachments'), 1, 'assigned employee can still read clean but not pending email attachments');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values
    ('velto-documents', 'a2000000-0000-4000-8000-000000000001/employee-upload.pdf')$$,
  'employee retains the existing permission to insert an object in their organization'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values
    ('velto-documents', 'a2000000-0000-4000-8000-000000000002/cross-tenant.pdf')$$,
  '42501', null, 'employee cannot insert into another organization'
);
select is(
  (select count(*)::integer from public.work_reports r
   join public.orders o on o.organization_id = r.organization_id and o.id = r.order_id
   where r.organization_id = 'a2000000-0000-4000-8000-000000000001'
     and o.customer_id = 'a3000000-0000-4000-8000-000000000001'),
  1, 'customer record shows only own reports whose order is currently visible'
);
select is(
  (select count(*)::integer from public.work_reports
   where id = 'a5000000-0000-4000-8000-000000000002'),
  1, 'own report remains visible after order assignment is removed'
);
select is(
  (select count(*)::integer from public.orders
   where id = 'a4000000-0000-4000-8000-000000000002'),
  0, 'removed assignment does not expose order details'
);
select is(
  (select count(*)::integer from public.work_reports r
   join public.orders o on o.organization_id = r.organization_id and o.id = r.order_id
   where r.organization_id = 'a2000000-0000-4000-8000-000000000002'
     and o.customer_id = 'a3000000-0000-4000-8000-000000000003'),
  0, 'employee cannot read another organization customer reports'
);

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-documents'), 0, 'inactive owner cannot read documents');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000006', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
select results_eq(format('select count(*)::integer from public.%I where id = %L', table_name, own_id),
  'values (1)', 'owner B reads own ' || table_name)
from (values
  ('organizations','a2000000-0000-4000-8000-000000000002'),
  ('properties','a7000000-0000-4000-8000-000000000002'),
  ('orders','a4000000-0000-4000-8000-000000000004'),
  ('work_reports','a5000000-0000-4000-8000-000000000005'),
  ('invoices','a8000000-0000-4000-8000-000000000002'),
  ('emails','a6000000-0000-4000-8000-000000000002'),
  ('documents','a9000000-0000-4000-8000-000000000002'),
  ('work_report_media','aa000000-0000-4000-8000-000000000002')
) as t(table_name, own_id);
select results_eq(format('select count(*)::integer from public.%I where id = %L', table_name, foreign_id),
  'values (0)', 'owner B cannot read foreign ' || table_name || ' by ID')
from (values
  ('organizations','a2000000-0000-4000-8000-000000000001'),
  ('properties','a7000000-0000-4000-8000-000000000001'),
  ('orders','a4000000-0000-4000-8000-000000000001'),
  ('work_reports','a5000000-0000-4000-8000-000000000001'),
  ('invoices','a8000000-0000-4000-8000-000000000001'),
  ('emails','a6000000-0000-4000-8000-000000000001'),
  ('documents','a9000000-0000-4000-8000-000000000001'),
  ('work_report_media','aa000000-0000-4000-8000-000000000001')
) as t(table_name, foreign_id);
select is((select count(*)::integer from public.customers where id = 'a3000000-0000-4000-8000-000000000003'), 1,
  'owner B can read its own customer');
select is((select count(*)::integer from public.customers where id = 'a3000000-0000-4000-8000-000000000001'), 0,
  'owner B cannot read customer A');
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-documents'), 1, 'other tenant owner reads only their own documents');

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'velto-documents'), 0, 'anonymous users cannot read documents');

select * from finish();
rollback;
