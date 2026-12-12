-- The customer record grants document downloads only to owners and admins.
do $$
begin
  update storage.buckets
  set public = false
  where id = 'velto-documents';
  if not found then
    raise exception 'The velto-documents bucket is missing; apply the document storage setup first';
  end if;
end;
$$;

drop policy if exists "velto members read own organization files"
on storage.objects;

drop policy if exists "velto owner admin read own organization files"
on storage.objects;

create policy "velto owner admin read own organization files"
on storage.objects for select to authenticated
using (
  bucket_id = 'velto-documents'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.has_organization_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner', 'admin']
    )
    else false
  end
);

-- A separate permissive Storage policy must not reopen this bucket.
drop policy if exists "velto document reads require owner or admin"
on storage.objects;

create policy "velto document reads require owner or admin"
on storage.objects as restrictive for select to public
using (
  bucket_id <> 'velto-documents'
  or case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.has_organization_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner', 'admin']
    )
    else false
  end
);
