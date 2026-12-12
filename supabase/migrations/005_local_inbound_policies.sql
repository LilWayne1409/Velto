grant select, insert, update on public.emails to authenticated;
grant select, insert on public.email_attachments to authenticated;

drop policy if exists "owner admin insert inbound emails"
on public.emails;
drop policy if exists "owner admin update inbound emails"
on public.emails;
drop policy if exists "owner admin insert inbound attachments"
on public.email_attachments;
drop policy if exists "owner admin upload own organization email attachments"
on storage.objects;

create policy "owner admin insert inbound emails"
on public.emails
for insert to authenticated
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "owner admin update inbound emails"
on public.emails
for update to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
)
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "owner admin insert inbound attachments"
on public.email_attachments
for insert to authenticated
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and exists (
    select 1
    from public.emails e
    where e.id = email_attachments.email_id
      and e.organization_id = email_attachments.organization_id
  )
);

drop policy if exists "clean email attachments visible to authorized users"
on storage.objects;

create policy "clean email attachments visible to organization members"
on storage.objects
for select to authenticated
using (
  bucket_id = 'velto-email-attachments'
  and exists (
    select 1
    from public.email_attachments a
    where a.storage_bucket = storage.objects.bucket_id
      and a.storage_path = storage.objects.name
      and a.scan_status = 'clean'
      and public.is_organization_member(a.organization_id)
  )
);

create policy "owner admin upload own organization email attachments"
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'velto-email-attachments'
  and public.has_organization_role(
    (storage.foldername(name))[1]::uuid,
    array['owner', 'admin']
  )
);

