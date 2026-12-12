begin;
select plan(12);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at) values
  ('b1000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'delivery-owner-a@rls-test.invalid', '', now(), now()),
  ('b1000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'delivery-admin-a@rls-test.invalid', '', now(), now()),
  ('b1000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'delivery-inactive-a@rls-test.invalid', '', now(), now()),
  ('b1000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'delivery-owner-b@rls-test.invalid', '', now(), now());
insert into public.organizations (id, name, slug) values
  ('b2000000-0000-4000-8000-000000000001', 'Delivery A', 'delivery-a'),
  ('b2000000-0000-4000-8000-000000000002', 'Delivery B', 'delivery-b');
insert into public.organization_members (organization_id, user_id, role_id, is_active)
select v.org::uuid, v.user_id::uuid, r.id, v.active from (values
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'owner', true),
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'admin', true),
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000003', 'admin', false),
  ('b2000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000004', 'owner', true)
) v(org, user_id, role_key, active) join public.roles r on r.key = v.role_key;
insert into public.email_mailboxes (id, organization_id, provider, provider_user_id, mailbox_email, access_token_ciphertext, refresh_token_ciphertext, token_expires_at)
values
  ('b3000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'microsoft_graph', 'a', 'a@example.test', 'encrypted', 'encrypted', now()),
  ('b3000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000002', 'microsoft_graph', 'b', 'b@example.test', 'encrypted', 'encrypted', now());
insert into public.emails (id, organization_id, provider, provider_message_id, from_address, subject, received_at) values
  ('b4000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'microsoft_graph', 'message-1', 'sender@example.test', 'One', now()),
  ('b4000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 'microsoft_graph', 'message-2', 'sender@example.test', 'Two', now()),
  ('b4000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000001', 'microsoft_graph', 'message-3', 'sender@example.test', 'Three', now()),
  ('b4000000-0000-4000-8000-000000000004', 'b2000000-0000-4000-8000-000000000001', 'mock', 'message-4', 'sender@example.test', 'Four', now());
insert into public.email_reply_drafts (id, organization_id, email_id, body, status, created_by, approved_by, approved_at) values
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000001', 'Approved', 'approved', 'b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', now()),
  ('b5000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000002', 'Draft', 'draft', 'b1000000-0000-4000-8000-000000000001', null, null),
  ('b5000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000003', 'Approved again', 'approved', 'b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', now()),
  ('b5000000-0000-4000-8000-000000000004', 'b2000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000004', 'Other provider', 'approved', 'b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', now());

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000001')$$, 'Owner may reserve an approved reply');
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000001')$$, '23505', null, 'A second reservation cannot cause duplicate delivery');
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000002', 'b3000000-0000-4000-8000-000000000001')$$, '42501', null, 'A draft cannot be sent without approval');
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000002')$$, '42501', null, 'A foreign mailbox cannot be used');
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000004', 'b3000000-0000-4000-8000-000000000001')$$, '42501', null, 'A different email provider cannot use Microsoft reply');
select throws_ok($$update public.email_reply_deliveries set status = 'failed'$$, '42501', null, 'Authenticated clients cannot alter delivery state');
select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000004', true);
select is((select count(*)::integer from public.email_reply_deliveries), 0, 'Another tenant cannot read delivery state');
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001')$$, '42501', null, 'Another tenant cannot reserve the reply');
select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000003', true);
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001')$$, '42501', null, 'Inactive admin cannot reserve a reply');
select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001')$$, 'Active admin can reserve an approved reply');
reset role;
update public.email_reply_deliveries set status = 'failed' where reply_id = 'b5000000-0000-4000-8000-000000000003';
set local role authenticated;
select lives_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001')$$, 'Confirmed failed deliveries may be retried');
reset role;
update public.email_reply_deliveries set status = 'uncertain' where reply_id = 'b5000000-0000-4000-8000-000000000003' and status = 'sending';
set local role authenticated;
select throws_ok($$select public.reserve_microsoft_reply_delivery('b5000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001')$$, '23505', null, 'Uncertain delivery cannot be resent automatically');
select * from finish();
rollback;
