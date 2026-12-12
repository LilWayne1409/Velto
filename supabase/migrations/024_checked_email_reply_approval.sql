create or replace function public.approve_email_reply_checked(
  p_reply_id uuid,
  p_expected_body text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  reply_draft public.email_reply_drafts%rowtype;
begin
  select d.* into reply_draft
  from public.email_reply_drafts d
  where d.id = p_reply_id
  for update;

  if not found then
    raise exception 'Antwortentwurf nicht gefunden' using errcode = 'P0001';
  end if;

  if not public.has_organization_role(
    reply_draft.organization_id,
    array['owner', 'admin']
  ) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;

  if reply_draft.status <> 'draft'
    or p_expected_body is null
    or reply_draft.body is distinct from p_expected_body
  then
    raise exception 'Antwortentwurf wurde geändert oder ist nicht mehr offen'
      using errcode = 'P0001';
  end if;

  update public.email_reply_drafts
  set status = 'approved',
      approved_by = auth.uid(),
      approved_at = now()
  where id = reply_draft.id
    and organization_id = reply_draft.organization_id;

  return 'approved';
end;
$$;

revoke all on function public.approve_email_reply_checked(uuid, text) from public, anon;
grant execute on function public.approve_email_reply_checked(uuid, text) to authenticated;
revoke all on function public.approve_email_reply(uuid) from public, anon, authenticated;
