alter table public.email_mailboxes
  drop constraint email_mailboxes_organization_id_key,
  add constraint email_mailboxes_organization_provider_user_key unique (organization_id, provider, provider_user_id),
  add constraint email_mailboxes_organization_id_id_key unique (organization_id, id),
  alter column access_token_ciphertext drop not null,
  alter column refresh_token_ciphertext drop not null,
  add column disconnected_at timestamptz;

alter table public.email_mailboxes
  add constraint email_mailboxes_connection_credentials_check check (
    (disconnected_at is null and access_token_ciphertext is not null and refresh_token_ciphertext is not null)
    or (disconnected_at is not null and access_token_ciphertext is null and refresh_token_ciphertext is null)
  );

alter table public.emails
  add column mailbox_id uuid,
  add constraint emails_organization_mailbox_fkey
    foreign key (organization_id, mailbox_id)
    references public.email_mailboxes (organization_id, id) on delete restrict,
  drop constraint emails_organization_id_provider_provider_message_id_key;

create unique index emails_inbound_unrouted_message_key
on public.emails (organization_id, provider, provider_message_id)
where mailbox_id is null;

create unique index emails_inbound_mailbox_message_key
on public.emails (organization_id, provider, mailbox_id, provider_message_id)
where mailbox_id is not null;

create or replace function public.reserve_microsoft_reply_delivery(p_reply_id uuid, p_mailbox_id uuid)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  reply public.email_reply_drafts%rowtype;
  delivery_id uuid;
begin
  select * into reply from public.email_reply_drafts where id = p_reply_id for update;
  if not found or not public.has_organization_role(reply.organization_id, array['owner', 'admin']) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if reply.status <> 'approved' or reply.approved_by is null or reply.approved_at is null then
    raise exception 'Antwort ist nicht freigegeben' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.email_mailboxes m
    join public.emails e on e.organization_id = m.organization_id
    where m.id = p_mailbox_id and m.organization_id = reply.organization_id
      and m.provider = 'microsoft_graph' and m.disconnected_at is null
      and e.id = reply.email_id and e.provider = 'microsoft_graph'
      and (e.mailbox_id is null or e.mailbox_id = m.id)
  ) then
    raise exception 'Postfach oder Nachricht nicht verfügbar' using errcode = '42501';
  end if;
  insert into public.email_reply_deliveries (organization_id, reply_id, mailbox_id, requested_by, status)
  values (reply.organization_id, reply.id, p_mailbox_id, auth.uid(), 'sending')
  returning id into delivery_id;
  return delivery_id;
exception
  when unique_violation then
    raise exception 'Antwort wurde bereits versendet oder ihr Versandstatus ist unklar' using errcode = '23505';
end;
$$;
