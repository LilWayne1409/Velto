create table public.employee_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  display_name text not null,
  token_hash text not null unique,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check ((accepted_at is null) = (accepted_by is null))
);

create index employee_invitations_organization_created_idx
  on public.employee_invitations (organization_id, created_at desc);

alter table public.employee_invitations enable row level security;

create policy "employee invitations manager select"
on public.employee_invitations
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "employee invitations manager insert"
on public.employee_invitations
for insert with check (
  created_by = auth.uid()
  and public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "employee invitations manager delete"
on public.employee_invitations
for delete using (
  accepted_at is null
  and public.has_organization_role(organization_id, array['owner', 'admin'])
);

grant select, insert, delete on public.employee_invitations to authenticated;

create or replace function public.get_employee_invitation(
  p_invitation_token text
) returns table (
  email text,
  display_name text,
  organization_name text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select i.email, i.display_name, o.name, i.expires_at
  from public.employee_invitations i
  join public.organizations o on o.id = i.organization_id
  where p_invitation_token is not null
    and length(p_invitation_token) >= 32
    and i.token_hash = encode(digest(p_invitation_token, 'sha256'), 'hex')
    and i.accepted_at is null
    and i.expires_at > now()
  limit 1;
$$;

revoke all on function public.get_employee_invitation(text) from public;
grant execute on function public.get_employee_invitation(text) to anon, authenticated;

create or replace function public.accept_employee_invitation(
  p_invitation_token text
) returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  invitation public.employee_invitations%rowtype;
  authenticated_email text;
  employee_role_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden';
  end if;

  if p_invitation_token is null or length(p_invitation_token) < 32 then
    raise exception 'Einladung ungültig oder abgelaufen';
  end if;

  select lower(u.email)
  into authenticated_email
  from auth.users u
  where u.id = auth.uid();

  if authenticated_email is null then
    raise exception 'Für dieses Konto ist keine E-Mail-Adresse hinterlegt';
  end if;

  select *
  into invitation
  from public.employee_invitations i
  where i.token_hash = encode(digest(p_invitation_token, 'sha256'), 'hex')
  for update;

  if not found or invitation.accepted_at is not null or invitation.expires_at <= now() then
    raise exception 'Einladung ungültig oder abgelaufen';
  end if;

  if lower(invitation.email) <> authenticated_email then
    raise exception 'Diese Einladung ist für eine andere E-Mail-Adresse bestimmt';
  end if;

  if exists (
    select 1
    from public.organization_members m
    where m.user_id = auth.uid()
  ) then
    raise exception 'Dieses Konto ist bereits einer Organisation zugeordnet';
  end if;

  select r.id
  into employee_role_id
  from public.roles r
  where r.key = 'employee';

  if employee_role_id is null then
    raise exception 'Mitarbeiterrolle ist nicht konfiguriert';
  end if;

  insert into public.organization_members (
    organization_id,
    user_id,
    role_id,
    display_name
  ) values (
    invitation.organization_id,
    auth.uid(),
    employee_role_id,
    invitation.display_name
  );

  update public.employee_invitations
  set accepted_at = now(),
      accepted_by = auth.uid()
  where id = invitation.id;

  return invitation.organization_id;
end;
$$;

revoke all on function public.accept_employee_invitation(text) from public;
grant execute on function public.accept_employee_invitation(text) to authenticated;
