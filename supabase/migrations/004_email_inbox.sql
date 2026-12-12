alter table public.organizations
add column if not exists inbound_email_address text unique;

create table public.emails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null,
  provider_message_id text not null,
  message_id text,
  in_reply_to text,
  references_ids text[] not null default '{}',
  from_address text not null,
  to_addresses text[] not null default '{}',
  cc_addresses text[] not null default '{}',
  subject text not null default '(Kein Betreff)',
  text_body text,
  html_body text,
  received_at timestamptz not null,
  processing_status text not null default 'received'
    check (processing_status in ('received', 'needs_review', 'processed', 'failed', 'ignored')),
  classification text
    check (classification in ('new_order', 'reply', 'customer_question', 'invoice', 'advertisement', 'other')),
  customer_id uuid references public.customers(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  processing_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider, provider_message_id)
);

create index emails_org_received_at_idx
on public.emails (organization_id, received_at desc);

create index emails_org_thread_idx
on public.emails (organization_id, message_id)
where message_id is not null;

create table public.email_attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email_id uuid not null references public.emails(id) on delete cascade,
  provider_attachment_id text,
  filename text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size >= 0),
  storage_bucket text not null default 'velto-email-attachments',
  storage_path text not null,
  checksum text,
  scan_status text not null default 'pending'
    check (scan_status in ('pending', 'clean', 'quarantined', 'failed')),
  created_at timestamptz not null default now(),
  unique (email_id, provider_attachment_id),
  unique (storage_bucket, storage_path)
);

create index email_attachments_email_idx
on public.email_attachments (organization_id, email_id);

create trigger emails_updated_at before update on public.emails
for each row execute function public.set_updated_at();

alter table public.emails enable row level security;
alter table public.email_attachments enable row level security;

create policy "emails visible to managers and assigned employees"
on public.emails
for select to authenticated
using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or (
    order_id is not null
    and exists (
      select 1
      from public.order_assignments a
      where a.organization_id = emails.organization_id
        and a.order_id = emails.order_id
        and a.user_id = (select auth.uid())
    )
  )
);

create policy "email attachments visible when email is visible"
on public.email_attachments
for select to authenticated
using (
  exists (
    select 1
    from public.emails e
    where e.id = email_attachments.email_id
      and e.organization_id = email_attachments.organization_id
  )
);

grant select on public.emails, public.email_attachments to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'velto-email-attachments',
  'velto-email-attachments',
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

create policy "clean email attachments visible to authorized users"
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
  )
);

