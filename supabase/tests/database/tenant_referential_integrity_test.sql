begin;

select no_plan();

insert into public.organizations (id, name, slug) values
  ('62000000-0000-4000-8000-000000000001', 'Integrity Test A', 'integrity-test-a'),
  ('62000000-0000-4000-8000-000000000002', 'Integrity Test B', 'integrity-test-b');

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('61000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'integrity-owner-a@rls-test.invalid', '', now(), now(), now()),
  ('61000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'integrity-employee-a@rls-test.invalid', '', now(), now(), now()),
  ('61000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'integrity-owner-b@rls-test.invalid', '', now(), now(), now());

insert into public.organization_members (organization_id, user_id, role_id)
select v.organization_id, v.user_id, r.id
from (values
  ('62000000-0000-4000-8000-000000000001'::uuid, '61000000-0000-4000-8000-000000000001'::uuid, 'owner'),
  ('62000000-0000-4000-8000-000000000001'::uuid, '61000000-0000-4000-8000-000000000002'::uuid, 'employee'),
  ('62000000-0000-4000-8000-000000000002'::uuid, '61000000-0000-4000-8000-000000000003'::uuid, 'owner')
) as v(organization_id, user_id, role_key)
join public.roles r on r.key = v.role_key;

insert into public.customers (id, organization_id, name) values
  ('63000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001', 'Customer A'),
  ('63000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002', 'Customer B'),
  ('63000000-0000-4000-8000-000000000003', '62000000-0000-4000-8000-000000000001', 'Customer A2'),
  ('63000000-0000-4000-8000-000000000004', '62000000-0000-4000-8000-000000000001', 'Customer for delete');

insert into public.properties (id, organization_id, customer_id, name) values
  ('64000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001',
   '63000000-0000-4000-8000-000000000001', 'Property A'),
  ('64000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002',
   '63000000-0000-4000-8000-000000000002', 'Property B'),
  ('64000000-0000-4000-8000-000000000003', '62000000-0000-4000-8000-000000000001',
   '63000000-0000-4000-8000-000000000003', 'Property A2');

insert into public.orders (
  id, organization_id, order_number, title, customer_id, property_id
) values
  ('65000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001',
   'INT-A-1', 'Order A', '63000000-0000-4000-8000-000000000001',
   '64000000-0000-4000-8000-000000000001'),
  ('65000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002',
   'INT-B-1', 'Order B', '63000000-0000-4000-8000-000000000002',
   '64000000-0000-4000-8000-000000000002'),
  ('65000000-0000-4000-8000-000000000003', '62000000-0000-4000-8000-000000000001',
   'INT-A-2', 'Order A2', '63000000-0000-4000-8000-000000000003',
   '64000000-0000-4000-8000-000000000003'),
  ('65000000-0000-4000-8000-000000000004', '62000000-0000-4000-8000-000000000001',
   'INT-A-DELETE', 'Order for delete', '63000000-0000-4000-8000-000000000004', null);

insert into public.invoices (
  id, organization_id, order_id, customer_id, invoice_number,
  invoice_date, gross_amount
) values
  ('66000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001',
   '65000000-0000-4000-8000-000000000001', '63000000-0000-4000-8000-000000000001',
   'INT-A-1', current_date, 100),
  ('66000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002',
   '65000000-0000-4000-8000-000000000002', '63000000-0000-4000-8000-000000000002',
   'INT-B-1', current_date, 100);

insert into public.emails (
  id, organization_id, provider, provider_message_id, from_address, received_at,
  customer_id, order_id
) values
  ('67000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001',
   'test', 'integrity-email-a', 'a@example.invalid', now(),
   '63000000-0000-4000-8000-000000000001', '65000000-0000-4000-8000-000000000001'),
  ('67000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002',
   'test', 'integrity-email-b', 'b@example.invalid', now(),
   '63000000-0000-4000-8000-000000000002', '65000000-0000-4000-8000-000000000002'),
  ('67000000-0000-4000-8000-000000000004', '62000000-0000-4000-8000-000000000001',
   'test', 'integrity-email-a-draft-valid', 'a@example.invalid', now(),
   '63000000-0000-4000-8000-000000000001', '65000000-0000-4000-8000-000000000001'),
  ('67000000-0000-4000-8000-000000000005', '62000000-0000-4000-8000-000000000001',
   'test', 'integrity-email-a-draft-invalid', 'a@example.invalid', now(),
   '63000000-0000-4000-8000-000000000001', '65000000-0000-4000-8000-000000000001');

insert into public.ai_runs (
  id, organization_id, email_id, provider_id, model, prompt_version,
  input_sha256, status, created_by
) values
  ('68000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001',
   '67000000-0000-4000-8000-000000000001', 'test', 'test', 'test',
   repeat('a', 64), 'completed', '61000000-0000-4000-8000-000000000001'),
  ('68000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002',
   '67000000-0000-4000-8000-000000000002', 'test', 'test', 'test',
   repeat('b', 64), 'completed', '61000000-0000-4000-8000-000000000003'),
  ('68000000-0000-4000-8000-000000000004', '62000000-0000-4000-8000-000000000001',
   '67000000-0000-4000-8000-000000000004', 'test', 'test', 'test',
   repeat('e', 64), 'completed', '61000000-0000-4000-8000-000000000001'),
  ('68000000-0000-4000-8000-000000000005', '62000000-0000-4000-8000-000000000001',
   '67000000-0000-4000-8000-000000000005', 'test', 'test', 'test',
   repeat('f', 64), 'completed', '61000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::integer
   from public.emails
   where id = '67000000-0000-4000-8000-000000000001'
     and organization_id = '62000000-0000-4000-8000-000000000001'
     and customer_id = '63000000-0000-4000-8000-000000000001'
     and order_id = '65000000-0000-4000-8000-000000000001'),
  1,
  'An email can reference its organization customer and order'
);

select is(
  (select count(*)::integer
   from public.ai_runs
   where id = '68000000-0000-4000-8000-000000000001'
     and organization_id = '62000000-0000-4000-8000-000000000001'
     and email_id = '67000000-0000-4000-8000-000000000001'),
  1,
  'An AI run can reference an email in its organization'
);

select lives_ok(
  $$insert into public.properties (organization_id, customer_id, name)
    values ('62000000-0000-4000-8000-000000000001',
            '63000000-0000-4000-8000-000000000001', 'Valid property')$$,
  'A property can reference a customer in its organization'
);

select throws_ok(
  $$insert into public.properties (organization_id, customer_id, name)
    values ('62000000-0000-4000-8000-000000000001',
            '63000000-0000-4000-8000-000000000002', 'Cross-tenant property')$$,
  '23503', null,
  'A property cannot reference a customer in another organization'
);

select lives_ok(
  $$insert into public.orders (
      organization_id, order_number, title, customer_id, property_id
    ) values (
      '62000000-0000-4000-8000-000000000001', 'INT-A-VALID', 'Valid order',
      '63000000-0000-4000-8000-000000000001',
      '64000000-0000-4000-8000-000000000001'
    )$$,
  'An order can reference its organization customer and property'
);

select throws_ok(
  $$insert into public.orders (organization_id, order_number, title, customer_id)
    values ('62000000-0000-4000-8000-000000000001', 'INT-A-BAD-CUSTOMER',
            'Cross-tenant customer', '63000000-0000-4000-8000-000000000002')$$,
  '23503', null,
  'An order cannot reference a customer in another organization'
);

select throws_ok(
  $$insert into public.orders (
      organization_id, order_number, title, customer_id, property_id
    ) values (
      '62000000-0000-4000-8000-000000000001', 'INT-A-BAD-PROPERTY',
      'Cross-tenant property', '63000000-0000-4000-8000-000000000001',
      '64000000-0000-4000-8000-000000000002'
    )$$,
  '23503', null,
  'An order cannot reference a property in another organization'
);

select throws_ok(
  $$insert into public.orders (
      organization_id, order_number, title, customer_id, property_id
    ) values (
      '62000000-0000-4000-8000-000000000001', 'INT-A-MISMATCHED-PROPERTY',
      'Mismatched property', '63000000-0000-4000-8000-000000000001',
      '64000000-0000-4000-8000-000000000003'
    )$$,
  '23503', null,
  'An order property must belong to its selected customer'
);

select lives_ok(
  $$insert into public.documents (
      organization_id, customer_id, property_id, order_id, filename, storage_path
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000001',
      '64000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000001',
      'valid.pdf', 'integrity/a/valid.pdf'
    )$$,
  'A document can reference entities in its organization'
);

select throws_ok(
  $$insert into public.documents (organization_id, customer_id, filename, storage_path)
    values ('62000000-0000-4000-8000-000000000001',
            '63000000-0000-4000-8000-000000000002',
            'bad-customer.pdf', 'integrity/a/bad-customer.pdf')$$,
  '23503', null,
  'A document cannot reference a customer in another organization'
);

select throws_ok(
  $$insert into public.documents (organization_id, property_id, filename, storage_path)
    values ('62000000-0000-4000-8000-000000000001',
            '64000000-0000-4000-8000-000000000002',
            'bad-property.pdf', 'integrity/a/bad-property.pdf')$$,
  '23503', null,
  'A document cannot reference a property in another organization'
);

select throws_ok(
  $$insert into public.documents (organization_id, order_id, filename, storage_path)
    values ('62000000-0000-4000-8000-000000000001',
            '65000000-0000-4000-8000-000000000002',
            'bad-order.pdf', 'integrity/a/bad-order.pdf')$$,
  '23503', null,
  'A document cannot reference an order in another organization'
);

select lives_ok(
  $$insert into public.work_reports (
      organization_id, order_id, employee_id, work_performed
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002', 'Inspection'
    )$$,
  'A work report can reference an organization order and employee'
);

select throws_ok(
  $$insert into public.work_reports (
      organization_id, order_id, employee_id, work_performed
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000002',
      '61000000-0000-4000-8000-000000000002', 'Cross-tenant order'
    )$$,
  '42501', null,
  'The report order guard rejects an order in another organization'
);

select throws_ok(
  $$update public.work_reports set order_id = '65000000-0000-4000-8000-000000000002'
    where organization_id = '62000000-0000-4000-8000-000000000001'
      and work_performed = 'Inspection'$$,
  '23503', null,
  'The report foreign key also rejects an order in another organization'
);

select throws_ok(
  $$insert into public.work_reports (
      organization_id, order_id, employee_id, work_performed
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000003', 'Cross-tenant employee'
    )$$,
  '23503', null,
  'A work report cannot reference an employee from another organization'
);

select lives_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('62000000-0000-4000-8000-000000000001',
            '65000000-0000-4000-8000-000000000001',
            '61000000-0000-4000-8000-000000000002')$$,
  'An order assignment can reference an order and member in its organization'
);

select throws_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('62000000-0000-4000-8000-000000000001',
            '65000000-0000-4000-8000-000000000002',
            '61000000-0000-4000-8000-000000000002')$$,
  '23503', null,
  'An order assignment cannot reference an order in another organization'
);

select throws_ok(
  $$insert into public.order_assignments (organization_id, order_id, user_id)
    values ('62000000-0000-4000-8000-000000000001',
            '65000000-0000-4000-8000-000000000001',
            '61000000-0000-4000-8000-000000000003')$$,
  '23503', null,
  'An order assignment cannot reference a member from another organization'
);

select lives_ok(
  $$insert into public.order_status_history (
      organization_id, order_id, to_status
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000001', 'in_progress'
    )$$,
  'Order history can reference an order in its organization'
);

select throws_ok(
  $$insert into public.order_status_history (
      organization_id, order_id, to_status
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000002', 'in_progress'
    )$$,
  '23503', null,
  'Order history cannot reference an order in another organization'
);

select lives_ok(
  $$insert into public.order_activities (organization_id, order_id, event_type)
    values ('62000000-0000-4000-8000-000000000001',
            '65000000-0000-4000-8000-000000000001', 'test')$$,
  'An order activity can reference an order in its organization'
);

select throws_ok(
  $$insert into public.order_activities (organization_id, order_id, event_type)
    values ('62000000-0000-4000-8000-000000000001',
            '65000000-0000-4000-8000-000000000002', 'cross-tenant')$$,
  '23503', null,
  'An order activity cannot reference an order in another organization'
);

select lives_ok(
  $$insert into public.invoices (
      organization_id, order_id, customer_id, invoice_number, invoice_date, gross_amount
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000001',
      'INT-A-VALID', current_date, 100
    )$$,
  'An invoice can reference an order and customer in its organization'
);

select throws_ok(
  $$insert into public.invoices (
      organization_id, customer_id, invoice_number, invoice_date, gross_amount
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000002',
      'INT-A-BAD-CUSTOMER', current_date, 100
    )$$,
  '23503', null,
  'An invoice cannot reference a customer in another organization'
);

select throws_ok(
  $$insert into public.invoices (
      organization_id, order_id, invoice_number, invoice_date, gross_amount
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000002',
      'INT-A-BAD-ORDER', current_date, 100
    )$$,
  '23503', null,
  'An invoice cannot reference an order in another organization'
);

select throws_ok(
  $$insert into public.invoices (
      organization_id, order_id, customer_id, invoice_number, invoice_date, gross_amount
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '65000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000003',
      'INT-A-MISMATCHED-CUSTOMER', current_date, 100
    )$$,
  '23503', null,
  'An invoice customer must match its referenced order customer'
);

select lives_ok(
  $$insert into public.invoice_items (
      organization_id, invoice_id, position, description, quantity, unit,
      unit_net_amount, tax_rate, net_amount, tax_amount, gross_amount
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '66000000-0000-4000-8000-000000000001', 1, 'Valid item', 1, 'unit',
      100, 0, 100, 0, 100
    )$$,
  'An invoice item can reference an invoice in its organization'
);

select throws_ok(
  $$insert into public.invoice_items (
      organization_id, invoice_id, position, description, quantity, unit,
      unit_net_amount, tax_rate, net_amount, tax_amount, gross_amount
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '66000000-0000-4000-8000-000000000002', 1, 'Cross-tenant item', 1, 'unit',
      100, 0, 100, 0, 100
    )$$,
  '23503', null,
  'An invoice item cannot reference an invoice in another organization'
);

select lives_ok(
  $$insert into public.invoice_payments (organization_id, invoice_id, amount)
    values ('62000000-0000-4000-8000-000000000001',
            '66000000-0000-4000-8000-000000000001', 10)$$,
  'An invoice payment can reference an invoice in its organization'
);

select throws_ok(
  $$insert into public.invoice_payments (organization_id, invoice_id, amount)
    values ('62000000-0000-4000-8000-000000000001',
            '66000000-0000-4000-8000-000000000002', 10)$$,
  '23503', null,
  'An invoice payment cannot reference an invoice in another organization'
);

select throws_ok(
  $$insert into public.emails (
      organization_id, provider, provider_message_id, from_address, received_at, customer_id
    ) values (
      '62000000-0000-4000-8000-000000000001', 'test', 'bad-email-customer',
      'b@example.invalid', now(), '63000000-0000-4000-8000-000000000002'
    )$$,
  '23503', null,
  'An email cannot reference a customer in another organization'
);

select throws_ok(
  $$insert into public.emails (
      organization_id, provider, provider_message_id, from_address, received_at, order_id
    ) values (
      '62000000-0000-4000-8000-000000000001', 'test', 'bad-email-order',
      'b@example.invalid', now(), '65000000-0000-4000-8000-000000000002'
    )$$,
  '23503', null,
  'An email cannot reference an order in another organization'
);

select throws_ok(
  $$insert into public.email_attachments (
      organization_id, email_id, filename, mime_type, byte_size, storage_path
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000002',
      'cross-tenant.pdf', 'application/pdf', 1, 'integrity/a/cross-tenant.pdf'
    )$$,
  '23503', null,
  'An email attachment cannot reference an email in another organization'
);

select lives_ok(
  $$insert into public.email_attachments (
      organization_id, email_id, filename, mime_type, byte_size, storage_path
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000001',
      'valid.pdf', 'application/pdf', 1, 'integrity/a/valid-attachment.pdf'
    )$$,
  'An email attachment can reference an email in its organization'
);

select throws_ok(
  $$insert into public.ai_runs (
      organization_id, email_id, provider_id, model, prompt_version,
      input_sha256, status, created_by
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000002',
      'test', 'test', 'test', repeat('c', 64), 'completed',
      '61000000-0000-4000-8000-000000000001'
    )$$,
  '23503', null,
  'An AI run cannot reference an email in another organization'
);

select lives_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, customer_id, property_id,
      title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000001',
      '68000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000001',
      '64000000-0000-4000-8000-000000000001',
      'Valid draft', 'Valid description', 0.9
    )$$,
  'An order draft can reference its organization email, AI run, customer, and property'
);

select throws_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000002',
      '68000000-0000-4000-8000-000000000001',
      'Cross-tenant email', 'Invalid', 0.5
    )$$,
  '23503', null,
  'An order draft cannot reference an email in another organization'
);

select throws_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000004',
      '68000000-0000-4000-8000-000000000002',
      'Cross-tenant AI run', 'Invalid', 0.5
    )$$,
  '23503', null,
  'An order draft cannot reference an AI run from another organization'
);

select throws_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, customer_id, title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000005',
      '68000000-0000-4000-8000-000000000005',
      '63000000-0000-4000-8000-000000000002',
      'Cross-tenant customer', 'Invalid', 0.5
    )$$,
  '23503', null,
  'An order draft cannot reference a customer in another organization'
);

select throws_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, property_id, title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000004',
      '68000000-0000-4000-8000-000000000004',
      '64000000-0000-4000-8000-000000000002',
      'Cross-tenant property', 'Invalid', 0.5
    )$$,
  '23503', null,
  'An order draft cannot reference a property in another organization'
);

select throws_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, customer_id, property_id,
      title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000005',
      '68000000-0000-4000-8000-000000000005',
      '63000000-0000-4000-8000-000000000001',
      '64000000-0000-4000-8000-000000000003',
      'Mismatched property', 'Invalid', 0.5
    )$$,
  '23503', null,
  'An order draft property must belong to its selected customer'
);

select lives_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, created_order_id,
      title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000004',
      '68000000-0000-4000-8000-000000000004',
      '65000000-0000-4000-8000-000000000001',
      'Created order reference', 'Valid', 0.5
    )$$,
  'An order draft can reference a created order in its organization'
);

select throws_ok(
  $$insert into public.order_drafts (
      organization_id, email_id, ai_run_id, created_order_id,
      title, description, confidence
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '67000000-0000-4000-8000-000000000005',
      '68000000-0000-4000-8000-000000000005',
      '65000000-0000-4000-8000-000000000002',
      'Cross-tenant created order', 'Invalid', 0.5
    )$$,
  '23503', null,
  'An order draft cannot reference a created order in another organization'
);

select throws_ok(
  $$insert into public.offline_order_requests (
      id, organization_id, requester_id, title, customer_name, created_order_id
    ) values (
      '6a000000-0000-4000-8000-000000000001',
      '62000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002',
      'Cross-tenant created order', 'Customer',
      '65000000-0000-4000-8000-000000000002'
    )$$,
  '23503', null,
  'An offline order request cannot reference a created order in another organization'
);

select lives_ok(
  $$insert into public.offline_order_requests (
      id, organization_id, requester_id, title, customer_name, created_order_id
    ) values (
      '6a000000-0000-4000-8000-000000000003',
      '62000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002',
      'Valid offline order', 'Customer',
      '65000000-0000-4000-8000-000000000001'
    )$$,
  'An offline order request can reference a created order in its organization'
);

select lives_ok(
  $$insert into public.notifications (
      organization_id, user_id, type, title, entity_type, entity_id
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002',
      'order_update', 'Order updated', 'order',
      '65000000-0000-4000-8000-000000000001'
    )$$,
  'A notification can reference an entity in its organization'
);

select throws_ok(
  $$insert into public.notifications (
      organization_id, user_id, type, title, entity_type, entity_id
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002',
      'order_update', 'Cross-tenant order', 'order',
      '65000000-0000-4000-8000-000000000002'
    )$$,
  '23503', null,
  'A notification cannot reference an entity in another organization'
);

select throws_ok(
  $$insert into public.notifications (
      organization_id, user_id, type, title, entity_type, entity_id
    ) values (
      '62000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002',
      'unknown', 'Unknown entity type', 'unsupported_entity',
      '65000000-0000-4000-8000-000000000001'
    )$$,
  '23503', null,
  'A polymorphic notification reference must use a supported entity type'
);

select lives_ok(
  $$insert into public.audit_logs (
      organization_id, action, entity_type, entity_id
    ) values (
      '62000000-0000-4000-8000-000000000001',
      'updated', 'order', '65000000-0000-4000-8000-000000000001'
    )$$,
  'An audit entry can reference an entity in its organization'
);

select throws_ok(
  $$insert into public.audit_logs (
      organization_id, action, entity_type, entity_id
    ) values (
      '62000000-0000-4000-8000-000000000001',
      'updated', 'order', '65000000-0000-4000-8000-000000000002'
    )$$,
  '23503', null,
  'An audit entry cannot reference an entity in another organization'
);

insert into public.emails (
  id, organization_id, provider, provider_message_id, from_address, received_at,
  customer_id, order_id
) values (
  '67000000-0000-4000-8000-000000000003',
  '62000000-0000-4000-8000-000000000001',
  'test', 'integrity-email-set-null', 'delete@example.invalid', now(),
  '63000000-0000-4000-8000-000000000004',
  '65000000-0000-4000-8000-000000000004'
);

insert into public.ai_runs (
  id, organization_id, email_id, provider_id, model, prompt_version,
  input_sha256, status, created_by
) values (
  '68000000-0000-4000-8000-000000000003',
  '62000000-0000-4000-8000-000000000001',
  '67000000-0000-4000-8000-000000000003',
  'test', 'test', 'test', repeat('d', 64), 'completed',
  '61000000-0000-4000-8000-000000000001'
);

insert into public.order_drafts (
  organization_id, email_id, ai_run_id, created_order_id,
  title, description, confidence
) values (
  '62000000-0000-4000-8000-000000000001',
  '67000000-0000-4000-8000-000000000003',
  '68000000-0000-4000-8000-000000000003',
  '65000000-0000-4000-8000-000000000004',
  'Draft with created order', 'Valid', 0.5
);

select lives_ok(
  $$insert into public.offline_order_requests (
      id, organization_id, requester_id, title, customer_name, created_order_id
    ) values (
      '6a000000-0000-4000-8000-000000000002',
      '62000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000002',
      'Offline request with created order', 'Customer',
      '65000000-0000-4000-8000-000000000004'
    )$$,
  'An offline request can be inserted with a created order in its organization'
);

select lives_ok(
  $$delete from public.orders
    where id = '65000000-0000-4000-8000-000000000004'$$,
  'Deleting an order preserves existing SET NULL behavior'
);

select is(
  (select count(*)::integer
   from public.emails
   where id = '67000000-0000-4000-8000-000000000003'
     and organization_id = '62000000-0000-4000-8000-000000000001'
     and order_id is null),
  1,
  'Deleting a referenced order nulls only the email order_id'
);

select is(
  (select count(*)::integer
   from public.order_drafts
   where email_id = '67000000-0000-4000-8000-000000000003'
     and organization_id = '62000000-0000-4000-8000-000000000001'
     and created_order_id is null),
  1,
  'Deleting a referenced order nulls only the draft created_order_id'
);

select is(
  (select count(*)::integer
   from public.offline_order_requests
   where id = '6a000000-0000-4000-8000-000000000002'
     and organization_id = '62000000-0000-4000-8000-000000000001'
     and created_order_id is null),
  1,
  'Deleting a referenced order nulls only the offline request created_order_id'
);

select lives_ok(
  $$delete from public.customers
    where id = '63000000-0000-4000-8000-000000000004'$$,
  'Deleting a customer preserves the email SET NULL behavior'
);

select is(
  (select count(*)::integer
   from public.emails
   where id = '67000000-0000-4000-8000-000000000003'
     and organization_id = '62000000-0000-4000-8000-000000000001'
     and customer_id is null),
  1,
  'Deleting a referenced customer nulls only the email customer_id'
);

select * from finish();
rollback;
