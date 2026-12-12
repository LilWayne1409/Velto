insert into storage.buckets (id, name, public, file_size_limit)
values ('velto-work-report-media', 'velto-work-report-media', false, 15728640);

create policy "report media only through trusted server"
on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'velto-work-report-media')
with check (bucket_id <> 'velto-work-report-media');

alter table public.work_reports
  add constraint work_reports_organization_id_order_key unique (organization_id, id, order_id);

create table public.work_report_media (
  id uuid primary key,
  organization_id uuid not null,
  report_id uuid not null,
  order_id uuid not null,
  customer_id uuid,
  property_id uuid,
  uploaded_by uuid not null,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('photo', 'audio')),
  filename text not null,
  mime_type text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 15728640),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  foreign key (organization_id, report_id, order_id)
    references public.work_reports (organization_id, id, order_id) on delete restrict,
  foreign key (organization_id, customer_id)
    references public.customers (organization_id, id) on delete restrict,
  foreign key (organization_id, property_id)
    references public.properties (organization_id, id) on delete restrict,
  foreign key (organization_id, uploaded_by)
    references public.organization_members (organization_id, user_id) on delete restrict,
  check (kind = 'photo' or (customer_id is null and property_id is null))
);

create index work_report_media_report_idx on public.work_report_media (organization_id, report_id, created_at);
create unique index work_report_media_no_duplicates_idx on public.work_report_media (
  organization_id, report_id, kind, sha256,
  coalesce(customer_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(property_id, '00000000-0000-0000-0000-000000000000'::uuid)
);
create index work_report_media_customer_idx on public.work_report_media (organization_id, customer_id, created_at desc, id desc) where customer_id is not null;
create index work_report_media_property_idx on public.work_report_media (organization_id, property_id, created_at desc, id desc) where property_id is not null;

alter table public.work_report_media enable row level security;
grant select on public.work_report_media to authenticated;
create policy "report media follows report visibility" on public.work_report_media
for select to authenticated using (
  public.is_organization_member(organization_id)
  and exists (
    select 1 from public.work_reports r
    where r.id = report_id and r.organization_id = work_report_media.organization_id
  )
);

create function public.save_work_report_media(
  p_id uuid, p_organization_id uuid, p_report_id uuid, p_actor uuid,
  p_kind text, p_filename text, p_mime_type text, p_byte_size integer,
  p_sha256 text, p_customer_id uuid, p_property_id uuid
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  report public.work_reports%rowtype;
  actor_role text;
  linked_order public.orders%rowtype;
begin
  select roles.key into actor_role from public.organization_members members
  join public.roles roles on roles.id = members.role_id
  where members.organization_id = p_organization_id and members.user_id = p_actor and members.is_active
  for share of members;
  select * into report from public.work_reports
  where id = p_report_id and organization_id = p_organization_id for update;
  if actor_role is null or report.id is null or not (
    actor_role in ('owner', 'admin')
    or (report.employee_id = p_actor and report.status in ('draft', 'submitted'))
  ) then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_customer_id is not null or p_property_id is not null then
    select * into linked_order from public.orders where id = report.order_id and organization_id = p_organization_id for share;
    if actor_role not in ('owner', 'admin') then
      perform 1 from public.order_assignments
      where organization_id = p_organization_id and order_id = report.order_id and user_id = p_actor for share;
      if not found then raise exception 'Invalid association' using errcode = '42501'; end if;
    end if;
    if linked_order.id is null or (p_customer_id is not null and p_customer_id is distinct from linked_order.customer_id)
       or (p_property_id is not null and p_property_id is distinct from linked_order.property_id) then
      raise exception 'Invalid association' using errcode = '42501';
    end if;
  end if;
  insert into public.work_report_media (
    id, organization_id, report_id, order_id, uploaded_by, kind, filename, mime_type,
    byte_size, sha256, customer_id, property_id, storage_path
  ) values (
    p_id, p_organization_id, p_report_id, report.order_id, p_actor, p_kind, p_filename, p_mime_type,
    p_byte_size, p_sha256, p_customer_id, p_property_id, p_organization_id::text || '/' || p_report_id::text || '/' || p_id::text
  );
end;
$$;
revoke all on function public.save_work_report_media(uuid, uuid, uuid, uuid, text, text, text, integer, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_work_report_media(uuid, uuid, uuid, uuid, text, text, text, integer, text, uuid, uuid) to service_role;

create function public.remove_work_report_media(p_organization_id uuid, p_report_id uuid, p_id uuid, p_actor uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  report public.work_reports%rowtype;
  actor_role text;
  media_path text;
begin
  select roles.key into actor_role from public.organization_members members
  join public.roles roles on roles.id = members.role_id
  where members.organization_id = p_organization_id and members.user_id = p_actor and members.is_active
  for share of members;
  select * into report from public.work_reports
  where id = p_report_id and organization_id = p_organization_id for update;
  if actor_role is null or report.id is null or not (
    actor_role in ('owner', 'admin')
    or (report.employee_id = p_actor and report.status in ('draft', 'submitted'))
  ) then raise exception 'Not authorized' using errcode = '42501'; end if;
  delete from public.work_report_media where organization_id = p_organization_id and report_id = p_report_id and id = p_id
  returning storage_path into media_path;
  if media_path is null then raise exception 'Not found' using errcode = 'P0002'; end if;
  return media_path;
end;
$$;
revoke all on function public.remove_work_report_media(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_work_report_media(uuid, uuid, uuid, uuid) to service_role;
