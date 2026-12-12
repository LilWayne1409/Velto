create table public.email_mailboxes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique
    references public.organizations(id) on delete cascade,
  provider text not null check (provider = 'microsoft_graph'),
  provider_user_id text not null,
  mailbox_email text not null,
  access_token_ciphertext text not null,
  refresh_token_ciphertext text not null,
  token_expires_at timestamptz not null,
  last_synced_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger email_mailboxes_updated_at
before update on public.email_mailboxes
for each row execute function public.set_updated_at();

alter table public.email_mailboxes enable row level security;
revoke all on public.email_mailboxes from anon, authenticated;
grant all on public.email_mailboxes to service_role;
