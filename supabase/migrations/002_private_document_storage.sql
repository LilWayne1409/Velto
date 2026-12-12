insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'velto-documents',
  'velto-documents',
  false,
  20971520,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "velto members read own organization files"
on storage.objects for select to authenticated
using (
  bucket_id = 'velto-documents'
  and public.is_organization_member((storage.foldername(name))[1]::uuid)
);

create policy "velto members upload own organization files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'velto-documents'
  and public.is_organization_member((storage.foldername(name))[1]::uuid)
);

create policy "velto owner admin delete own organization files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'velto-documents'
  and public.has_organization_role(
    (storage.foldername(name))[1]::uuid,
    array['owner', 'admin']
  )
);
