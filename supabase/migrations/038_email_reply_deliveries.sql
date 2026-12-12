create table public.email_reply_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reply_id uuid not null,
  mailbox_id uuid references public.email_mailboxes(id) on delete set null,
  requested_by uuid references auth.users(id) on delete set null,
  status text not null check (status in ('sending', 'accepted', 'failed', 'uncertain')),
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, reply_id)
    references public.email_reply_drafts (organization_id, id) on delete cascade
);

create unique index email_reply_one_active_delivery
on public.email_reply_deliveries (organization_id, reply_id)
where status <> 'failed';

create trigger email_reply_deliveries_updated_at
before update on public.email_reply_deliveries
for each row execute function public.set_updated_at();

alter table public.email_reply_deliveries enable row level security;
revoke all on public.email_reply_deliveries from public, anon, authenticated;
grant select on public.email_reply_deliveries to authenticated;
grant all on public.email_reply_deliveries to service_role;

create policy "managers read reply deliveries"
on public.email_reply_deliveries for select to authenticated
using (public.has_organization_role(organization_id, array['owner', 'admin']));

create function public.reserve_microsoft_reply_delivery(p_reply_id uuid, p_mailbox_id uuid)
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
    where m.id = p_mailbox_id and m.organization_id = reply.organization_id
      and m.provider = 'microsoft_graph'
  ) or not exists (
    select 1 from public.emails e
    where e.id = reply.email_id and e.organization_id = reply.organization_id
      and e.provider = 'microsoft_graph'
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

revoke all on function public.reserve_microsoft_reply_delivery(uuid, uuid) from public, anon;
grant execute on function public.reserve_microsoft_reply_delivery(uuid, uuid) to authenticated;
