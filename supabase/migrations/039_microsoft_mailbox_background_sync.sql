alter table public.email_mailboxes
  add column auto_sync_enabled boolean not null default false,
  add column last_sync_error text
    check (last_sync_error in ('reauthorization_required', 'sync_failed'));
