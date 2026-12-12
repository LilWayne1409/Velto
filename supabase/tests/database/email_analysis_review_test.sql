begin;
select plan(10);

insert into public.organizations (id, name, slug) values
  ('88000000-0000-4000-8000-000000000001', 'Review A', 'review-a'),
  ('88000000-0000-4000-8000-000000000002', 'Review B', 'review-b');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values ('88100000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'review-owner@rls-test.invalid', '', now(), now(), now());
insert into public.organization_members (organization_id, user_id, role_id)
select '88000000-0000-4000-8000-000000000001',
  '88100000-0000-4000-8000-000000000001', id from public.roles where key = 'owner';
insert into public.customers (id, organization_id, name) values
  ('88200000-0000-4000-8000-000000000001', '88000000-0000-4000-8000-000000000001', 'Kunde A'),
  ('88200000-0000-4000-8000-000000000002', '88000000-0000-4000-8000-000000000002', 'Kunde B');
insert into public.properties (id, organization_id, customer_id, name) values
  ('88300000-0000-4000-8000-000000000001', '88000000-0000-4000-8000-000000000001',
   '88200000-0000-4000-8000-000000000001', 'Ort A');
insert into public.emails (id, organization_id, provider, provider_message_id, from_address, subject, received_at)
values ('88400000-0000-4000-8000-000000000001', '88000000-0000-4000-8000-000000000001',
  'test', 'review-test', 'synthetic@example.invalid', 'Test', now());
insert into public.ai_runs (id, organization_id, email_id, provider_id, model, prompt_version, input_sha256, status, output_json, created_by)
values ('88500000-0000-4000-8000-000000000001', '88000000-0000-4000-8000-000000000001',
  '88400000-0000-4000-8000-000000000001', 'openrouter', 'test', 'test', repeat('0', 64),
  'completed', '{"classification":"customer_question"}', '88100000-0000-4000-8000-000000000001');
insert into public.order_drafts (id, organization_id, email_id, ai_run_id, title, description, confidence)
values ('88600000-0000-4000-8000-000000000001', '88000000-0000-4000-8000-000000000001',
  '88400000-0000-4000-8000-000000000001', '88500000-0000-4000-8000-000000000001', 'Original', 'Original', 0.8);

set local role authenticated;
select set_config('request.jwt.claim.sub', '88100000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"88100000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select throws_ok($$select public.assign_email_review('88000000-0000-4000-8000-000000000002',
  '88600000-0000-4000-8000-000000000001', null, null)$$, '42501', null, 'Other tenant is rejected');
select throws_ok($$select public.assign_email_review('88000000-0000-4000-8000-000000000001',
  '88600000-0000-4000-8000-000000000001', '88200000-0000-4000-8000-000000000002', null)$$,
  '22023', null, 'Other tenant customer is rejected');
select lives_ok($$select public.assign_email_review('88000000-0000-4000-8000-000000000001',
  '88600000-0000-4000-8000-000000000001', '88200000-0000-4000-8000-000000000001',
  '88300000-0000-4000-8000-000000000001')$$, 'Customer and property are assigned');
select is((select customer_id from public.emails where id = '88400000-0000-4000-8000-000000000001'),
  '88200000-0000-4000-8000-000000000001'::uuid, 'Email assignment is persisted');
select is((select property_id from public.order_drafts where id = '88600000-0000-4000-8000-000000000001'),
  '88300000-0000-4000-8000-000000000001'::uuid, 'Property assignment is persisted');
select throws_ok($$update public.order_drafts set status = 'created'
  where id = '88600000-0000-4000-8000-000000000001'$$, 'P0001', null, 'Original non-order classification is protected');
select lives_ok($$select public.save_email_analysis_review('88000000-0000-4000-8000-000000000001',
  '88600000-0000-4000-8000-000000000001', '88500000-0000-4000-8000-000000000001',
  'Korrigiert', 'Beschreibung', 'high', array['Termin'],
  '{"ai_run_id":"88500000-0000-4000-8000-000000000001","classification":"new_order","customerName":"Kunde","contactName":null,"customerPhone":null,"customerAddress":null,"objectName":null,"objectAddress":null}')$$,
  'Manager can save a corrected classification');
select is((select classification from public.emails where id = '88400000-0000-4000-8000-000000000001'),
  'new_order', 'Email classification reflects correction');
select is((select output_json ->> 'classification' from public.ai_runs where id = '88500000-0000-4000-8000-000000000001'),
  'customer_question', 'Original AI output is preserved');
select lives_ok($$update public.order_drafts set status = 'created'
  where id = '88600000-0000-4000-8000-000000000001'$$, 'A corrected new-order classification passes the guard');
select * from finish();
rollback;
