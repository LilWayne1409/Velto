begin;

select plan(6);

insert into public.organizations (id, name, slug) values
  ('87000000-0000-4000-8000-000000000001', 'AI Guard A', 'ai-guard-a');

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('87100000-0000-4000-8000-000000000001',
   '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'ai-guard-owner@rls-test.invalid', '',
   now(), now(), now());

insert into public.organization_members (organization_id, user_id, role_id)
select
  '87000000-0000-4000-8000-000000000001',
  '87100000-0000-4000-8000-000000000001',
  r.id
from public.roles r
where r.key = 'owner';

insert into public.emails (
  id, organization_id, provider, provider_message_id, from_address, subject, received_at
) values
  ('87200000-0000-4000-8000-000000000001',
   '87000000-0000-4000-8000-000000000001', 'test', 'ai-guard-1',
   'one@example.invalid', 'Neue Bestellung', now()),
  ('87200000-0000-4000-8000-000000000002',
   '87000000-0000-4000-8000-000000000001', 'test', 'ai-guard-2',
   'two@example.invalid', 'Rückfrage', now());

select is(
  (select external_ai_processing_consent
   from public.organizations
   where id = '87000000-0000-4000-8000-000000000001'),
  false,
  'External AI consent defaults to disabled'
);

select ok(
  not has_table_privilege('authenticated', 'public.email_ai_jobs', 'select'),
  'Authenticated users cannot read service-only AI jobs'
);

insert into public.ai_runs (
  id, organization_id, email_id, provider_id, model, prompt_version,
  input_sha256, status, output_json, created_by
) values
  ('87300000-0000-4000-8000-000000000001',
   '87000000-0000-4000-8000-000000000001',
   '87200000-0000-4000-8000-000000000001',
   'openrouter', 'test-model', 'test', repeat('0', 64), 'completed',
   '{"classification":"new_order"}',
   '87100000-0000-4000-8000-000000000001'),
  ('87300000-0000-4000-8000-000000000002',
   '87000000-0000-4000-8000-000000000001',
   '87200000-0000-4000-8000-000000000002',
   'openrouter', 'test-model', 'test', repeat('0', 64), 'completed',
   '{"classification":"customer_question"}',
   '87100000-0000-4000-8000-000000000001');

insert into public.order_drafts (
  id, organization_id, email_id, ai_run_id, title, description, confidence
) values
  ('87400000-0000-4000-8000-000000000001',
   '87000000-0000-4000-8000-000000000001',
   '87200000-0000-4000-8000-000000000001',
   '87300000-0000-4000-8000-000000000001',
   'Neuer Auftrag', 'Beschreibung', 0.8),
  ('87400000-0000-4000-8000-000000000002',
   '87000000-0000-4000-8000-000000000001',
   '87200000-0000-4000-8000-000000000002',
   '87300000-0000-4000-8000-000000000002',
   'Kundenrückfrage', 'Beschreibung', 0.8);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '87100000-0000-4000-8000-000000000001',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"87100000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$select public.claim_email_ai_job(
      '87000000-0000-4000-8000-000000000001',
      '87200000-0000-4000-8000-000000000001',
      false
    )$$,
  '42501',
  null,
  'Authenticated users cannot claim automatic AI jobs'
);

select throws_ok(
  $$update public.order_drafts
    set status = 'created'
    where id = '87400000-0000-4000-8000-000000000002'$$,
  'P0001',
  'Only a new-order analysis can create an order',
  'Non-order classifications cannot be converted into created orders'
);

select is(
  (select status from public.order_drafts
   where id = '87400000-0000-4000-8000-000000000002'),
  'pending_review',
  'Failed status transition leaves the customer-question draft unchanged'
);

select lives_ok(
  $$update public.order_drafts
    set status = 'created'
    where id = '87400000-0000-4000-8000-000000000001'$$,
  'A new-order analysis may be approved'
);

select * from finish();
rollback;
