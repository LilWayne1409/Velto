begin;

select plan(12);

insert into public.organizations (id, name, slug) values
  ('86000000-0000-4000-8000-000000000001', 'Reply Approval A', 'reply-approval-a'),
  ('86000000-0000-4000-8000-000000000002', 'Reply Approval B', 'reply-approval-b');

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('86100000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'reply-owner-a@rls-test.invalid', '', now(), now(), now()),
  ('86100000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'reply-employee-a@rls-test.invalid', '', now(), now(), now()),
  ('86100000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'reply-owner-b@rls-test.invalid', '', now(), now(), now());

insert into public.organization_members (organization_id, user_id, role_id)
select v.organization_id, v.user_id, r.id
from (values
  ('86000000-0000-4000-8000-000000000001'::uuid, '86100000-0000-4000-8000-000000000001'::uuid, 'owner'),
  ('86000000-0000-4000-8000-000000000001'::uuid, '86100000-0000-4000-8000-000000000002'::uuid, 'employee'),
  ('86000000-0000-4000-8000-000000000002'::uuid, '86100000-0000-4000-8000-000000000003'::uuid, 'owner')
) as v(organization_id, user_id, role_key)
join public.roles r on r.key = v.role_key;

insert into public.emails (
  id, organization_id, provider, provider_message_id, from_address, subject, received_at
) values
  ('86200000-0000-4000-8000-000000000001', '86000000-0000-4000-8000-000000000001',
   'test', 'reply-a-1', 'customer-a@example.invalid', 'Service request', now()),
  ('86200000-0000-4000-8000-000000000002', '86000000-0000-4000-8000-000000000001',
   'test', 'reply-a-2', 'customer-a@example.invalid', 'Follow-up', now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '86100000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"86100000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select lives_ok(
  $$insert into public.email_reply_drafts (
      id, organization_id, email_id, body, created_by
    ) values
      ('86300000-0000-4000-8000-000000000001',
       '86000000-0000-4000-8000-000000000001',
       '86200000-0000-4000-8000-000000000001',
       'Vielen Dank für Ihre Nachricht.', '86100000-0000-4000-8000-000000000001'),
      ('86300000-0000-4000-8000-000000000002',
       '86000000-0000-4000-8000-000000000001',
       '86200000-0000-4000-8000-000000000002',
       'Wir prüfen Ihr Anliegen.', '86100000-0000-4000-8000-000000000001')$$,
  'Owner can create reply drafts for emails in their organization'
);

select lives_ok(
  $$update public.email_reply_drafts set body = 'Aktualisierte Antwort.'
    where id = '86300000-0000-4000-8000-000000000002'$$,
  'Another manager can update an open draft'
);

select throws_ok(
  $$select public.approve_email_reply_checked('86300000-0000-4000-8000-000000000002',
    'Wir prüfen Ihr Anliegen.')$$,
  'P0001', null,
  'A stale reviewed text cannot approve a changed draft'
);

select is(
  (select status from public.email_reply_drafts
   where id = '86300000-0000-4000-8000-000000000002'),
  'draft',
  'A stale approval leaves the draft open'
);

select lives_ok(
  $$select public.approve_email_reply_checked('86300000-0000-4000-8000-000000000001',
    'Vielen Dank für Ihre Nachricht.')$$,
  'Owner can explicitly approve a reply draft'
);

select is(
  (select count(*)::integer
   from public.email_reply_drafts
   where id = '86300000-0000-4000-8000-000000000001'
     and status = 'approved'
     and approved_by = '86100000-0000-4000-8000-000000000001'
     and approved_at is not null),
  1,
  'Approval records the approving user and timestamp'
);

select throws_ok(
  $$select public.approve_email_reply('86300000-0000-4000-8000-000000000002')$$,
  '42501', null,
  'The unchecked legacy approval cannot be called by authenticated users'
);

select set_config('request.jwt.claim.sub', '86100000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"86100000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select throws_ok(
  $$select public.approve_email_reply_checked('86300000-0000-4000-8000-000000000002',
    'Aktualisierte Antwort.')$$,
  '42501',
  null,
  'Employee cannot approve a reply'
);

select throws_ok(
  $$update public.email_reply_drafts
    set status = 'approved',
        approved_by = '86100000-0000-4000-8000-000000000002',
        approved_at = now()
    where id = '86300000-0000-4000-8000-000000000002'$$,
  '42501',
  null,
  'Direct authenticated updates cannot approve replies'
);

select is(
  (select count(*)::integer
   from public.email_reply_drafts
   where organization_id = '86000000-0000-4000-8000-000000000001'),
  0,
  'Employees cannot read manager-only reply drafts'
);

select set_config('request.jwt.claim.sub', '86100000-0000-4000-8000-000000000003', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"86100000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer
   from public.email_reply_drafts
   where organization_id = '86000000-0000-4000-8000-000000000001'),
  0,
  'A manager in another organization cannot read the reply drafts'
);

select throws_ok(
  $$select public.approve_email_reply_checked('86300000-0000-4000-8000-000000000002',
    'Aktualisierte Antwort.')$$,
  '42501', null,
  'A manager in another organization cannot approve the draft'
);

select * from finish();
rollback;
