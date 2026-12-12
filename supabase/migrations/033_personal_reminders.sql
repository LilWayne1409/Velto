create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  order_id uuid,
  title text not null check (length(btrim(title)) between 2 and 200),
  notes text check (length(notes) <= 2000),
  due_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reminders_organization_member_fkey
    foreign key (organization_id, user_id)
    references public.organization_members (organization_id, user_id) on delete cascade,
  constraint reminders_organization_order_fkey
    foreign key (organization_id, order_id)
    references public.orders (organization_id, id) on delete set null (order_id)
);

create index reminders_user_due_idx
  on public.reminders (organization_id, user_id, due_at, id)
  where completed_at is null;

create trigger reminders_updated_at before update on public.reminders
for each row execute function public.set_updated_at();

alter table public.reminders enable row level security;
grant select, insert, update, delete on public.reminders to authenticated;

create policy "reminders owner select" on public.reminders for select to authenticated
using (user_id = auth.uid() and public.is_organization_member(organization_id));

create policy "reminders owner insert" on public.reminders for insert to authenticated
with check (
  user_id = auth.uid() and public.is_organization_member(organization_id)
  and (order_id is null or exists (
    select 1 from public.orders o
    where o.organization_id = reminders.organization_id and o.id = reminders.order_id
  ))
);

create policy "reminders owner update" on public.reminders for update to authenticated
using (user_id = auth.uid() and public.is_organization_member(organization_id))
with check (user_id = auth.uid() and public.is_organization_member(organization_id));

create policy "reminders owner delete" on public.reminders for delete to authenticated
using (user_id = auth.uid() and public.is_organization_member(organization_id));

create function public.guard_reminder_order_change()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.user_id is distinct from old.user_id then
    raise exception 'Unternehmen und Eigentümer dürfen nicht geändert werden' using errcode = '42501';
  end if;
  if new.order_id is distinct from old.order_id and new.order_id is not null
    and not exists (
      select 1 from public.orders o
      where o.organization_id = new.organization_id and o.id = new.order_id
    ) then
    raise exception 'Auftrag nicht verfügbar' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger reminders_guard_order_change before update on public.reminders
for each row execute function public.guard_reminder_order_change();
