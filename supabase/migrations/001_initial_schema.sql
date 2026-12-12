create extension if not exists pgcrypto;

create type public.order_status as enum ('new', 'in_progress', 'completed', 'cancelled');
create type public.order_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.invoice_status as enum ('not_created', 'open', 'partially_paid', 'paid', 'overdue', 'cancelled');
create type public.work_report_status as enum ('draft', 'submitted', 'approved');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  email text,
  phone text,
  address text,
  currency text not null default 'EUR',
  timezone text not null default 'Europe/Berlin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in ('owner', 'admin', 'employee')),
  name text not null
);

insert into public.roles (key, name) values
  ('owner', 'Owner / Geschäftsführer'),
  ('admin', 'Administrator'),
  ('employee', 'Mitarbeiter');

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id),
  display_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_number text,
  name text not null,
  customer_type text not null default 'company',
  contact_name text,
  email text,
  phone text,
  address text,
  postal_code text,
  city text,
  country text not null default 'Deutschland',
  notes text,
  is_archived boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  name text not null,
  address text,
  property_type text,
  on_site_contact text,
  on_site_phone text,
  access_notes text,
  technical_information text,
  notes text,
  is_archived boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_number text not null,
  title text not null,
  description text,
  customer_id uuid references public.customers(id) on delete restrict,
  property_id uuid references public.properties(id) on delete restrict,
  contact_name text,
  contact_phone text,
  contact_email text,
  requested_date date,
  started_at timestamptz,
  completed_at timestamptz,
  status public.order_status not null default 'new',
  priority public.order_priority not null default 'normal',
  invoice_status public.invoice_status not null default 'not_created',
  agreed_price numeric(12,2),
  currency text not null default 'EUR',
  missing_information text[] not null default '{}',
  source text not null default 'manual',
  is_archived boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, order_number)
);

create table public.order_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_primary boolean not null default false,
  assigned_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (order_id, user_id)
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid references auth.users(id),
  reason text,
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  filename text not null,
  mime_type text,
  byte_size bigint,
  storage_bucket text not null default 'velto-documents',
  storage_path text not null,
  checksum text,
  confidentiality text not null default 'internal',
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.work_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  employee_id uuid not null references auth.users(id),
  report_date date not null default current_date,
  raw_notes text,
  work_performed text,
  used_material text,
  result text,
  open_items text,
  status public.work_report_status not null default 'draft',
  ai_generated boolean not null default false,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid references public.orders(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete restrict,
  invoice_number text not null,
  invoice_date date not null,
  due_date date,
  net_amount numeric(12,2),
  tax_amount numeric(12,2),
  gross_amount numeric(12,2) not null,
  currency text not null default 'EUR',
  status public.invoice_status not null default 'open',
  paid_amount numeric(12,2) not null default 0,
  paid_at date,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, invoice_number)
);

create table public.order_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid references auth.users(id),
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  message text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger organizations_updated_at before update on public.organizations
for each row execute function public.set_updated_at();
create trigger organization_members_updated_at before update on public.organization_members
for each row execute function public.set_updated_at();
create trigger customers_updated_at before update on public.customers
for each row execute function public.set_updated_at();
create trigger properties_updated_at before update on public.properties
for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders
for each row execute function public.set_updated_at();
create trigger work_reports_updated_at before update on public.work_reports
for each row execute function public.set_updated_at();
create trigger invoices_updated_at before update on public.invoices
for each row execute function public.set_updated_at();

create or replace function public.is_organization_member(org_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org_id
      and user_id = auth.uid()
      and is_active
  );
$$;

create or replace function public.has_organization_role(org_id uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.organization_members m
    join public.roles r on r.id = m.role_id
    where m.organization_id = org_id
      and m.user_id = auth.uid()
      and m.is_active
      and r.key = any(allowed_roles)
  );
$$;

alter table public.organizations enable row level security;
alter table public.roles enable row level security;
alter table public.organization_members enable row level security;
alter table public.customers enable row level security;
alter table public.properties enable row level security;
alter table public.orders enable row level security;
alter table public.order_assignments enable row level security;
alter table public.order_status_history enable row level security;
alter table public.documents enable row level security;
alter table public.work_reports enable row level security;
alter table public.invoices enable row level security;
alter table public.order_activities enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

create policy "members read organizations" on public.organizations
for select using (public.is_organization_member(id));
create policy "owners update organizations" on public.organizations
for update using (public.has_organization_role(id, array['owner']));

create policy "authenticated read roles" on public.roles
for select to authenticated using (true);

create policy "members read memberships" on public.organization_members
for select using (public.is_organization_member(organization_id));
create policy "owners and admins manage memberships" on public.organization_members
for all using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
) with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "customers tenant select" on public.customers
for select using (public.is_organization_member(organization_id));
create policy "customers tenant admin insert" on public.customers
for insert with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "customers tenant admin update" on public.customers
for update using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "customers tenant admin delete" on public.customers
for delete using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "properties tenant select" on public.properties
for select using (public.is_organization_member(organization_id));
create policy "properties tenant admin insert" on public.properties
for insert with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "properties tenant admin update" on public.properties
for update using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "properties tenant admin delete" on public.properties
for delete using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "orders tenant select" on public.orders
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or exists (
    select 1 from public.order_assignments a
    where a.order_id = orders.id and a.user_id = auth.uid()
  )
);
create policy "orders tenant admin insert" on public.orders
for insert with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "orders tenant admin update" on public.orders
for update using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or exists (
    select 1 from public.order_assignments a
    where a.order_id = orders.id and a.user_id = auth.uid()
  )
);

create policy "assignments tenant select" on public.order_assignments
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or user_id = auth.uid()
);
create policy "assignments tenant admin manage" on public.order_assignments
for all using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
) with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "order history tenant select" on public.order_status_history
for select using (public.is_organization_member(organization_id));
create policy "order history authenticated insert" on public.order_status_history
for insert with check (public.is_organization_member(organization_id));

create policy "documents tenant member select" on public.documents
for select using (public.is_organization_member(organization_id));
create policy "documents tenant member insert" on public.documents
for insert with check (public.is_organization_member(organization_id));

create policy "reports tenant select" on public.work_reports
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or employee_id = auth.uid()
);
create policy "reports tenant employee insert" on public.work_reports
for insert with check (
  public.is_organization_member(organization_id)
  and employee_id = auth.uid()
);
create policy "reports tenant owner admin update" on public.work_reports
for update using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "reports tenant employee update" on public.work_reports
for update using (employee_id = auth.uid() and status = 'draft');

create policy "invoices tenant admin select" on public.invoices
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);
create policy "invoices tenant admin manage" on public.invoices
for all using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
) with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy "activities tenant select" on public.order_activities
for select using (public.is_organization_member(organization_id));
create policy "activities tenant insert" on public.order_activities
for insert with check (public.is_organization_member(organization_id));

create policy "notifications own select" on public.notifications
for select using (user_id = auth.uid());
create policy "notifications own update" on public.notifications
for update using (user_id = auth.uid());
create policy "notifications system insert" on public.notifications
for insert with check (public.is_organization_member(organization_id));

create policy "audit owner admin select" on public.audit_logs
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
);

create or replace function public.create_initial_organization(
  organization_name text,
  organization_slug text,
  display_name text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_org_id uuid;
  owner_role_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  if exists (
    select 1 from public.organization_members
    where user_id = auth.uid()
  ) then
    raise exception 'Für diesen Benutzer besteht bereits eine Organisation';
  end if;

  insert into public.organizations (name, slug)
  values (btrim(organization_name), lower(regexp_replace(btrim(organization_slug), '[^a-zA-Z0-9-]', '-', 'g')))
  returning id into new_org_id;

  select id into owner_role_id
  from public.roles where key = 'owner';

  insert into public.organization_members (
    organization_id, user_id, role_id, display_name
  ) values (
    new_org_id, auth.uid(), owner_role_id, display_name
  );

  return new_org_id;
end;
$$;

revoke all on function public.create_initial_organization(text, text, text) from public;
grant execute on function public.create_initial_organization(text, text, text) to authenticated;

