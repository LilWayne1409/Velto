alter table public.customers
  add constraint customers_organization_id_id_key
  unique (organization_id, id);

alter table public.properties
  add constraint properties_organization_id_id_key
  unique (organization_id, id),
  add constraint properties_organization_id_id_customer_id_key
  unique (organization_id, id, customer_id);

alter table public.orders
  add constraint orders_organization_id_id_customer_id_key
  unique (organization_id, id, customer_id);

alter table public.invoices
  add constraint invoices_organization_id_id_key
  unique (organization_id, id);

alter table public.emails
  add constraint emails_organization_id_id_key
  unique (organization_id, id);

alter table public.ai_runs
  add constraint ai_runs_organization_id_id_key
  unique (organization_id, id),
  add constraint ai_runs_organization_id_id_email_id_key
  unique (organization_id, id, email_id);

alter table public.properties
  add constraint properties_organization_customer_fkey
  foreign key (organization_id, customer_id)
  references public.customers (organization_id, id)
  on delete restrict
  not valid;

alter table public.orders
  add constraint orders_organization_customer_fkey
  foreign key (organization_id, customer_id)
  references public.customers (organization_id, id)
  on delete restrict
  not valid,
  add constraint orders_organization_property_fkey
  foreign key (organization_id, property_id)
  references public.properties (organization_id, id)
  on delete restrict
  not valid,
  add constraint orders_organization_property_customer_fkey
  foreign key (organization_id, property_id, customer_id)
  references public.properties (organization_id, id, customer_id)
  on delete restrict
  not valid;

alter table public.documents
  add constraint documents_organization_customer_fkey
  foreign key (organization_id, customer_id)
  references public.customers (organization_id, id)
  on delete cascade
  not valid,
  add constraint documents_organization_property_fkey
  foreign key (organization_id, property_id)
  references public.properties (organization_id, id)
  on delete cascade
  not valid,
  add constraint documents_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete cascade
  not valid;

alter table public.work_reports
  add constraint work_reports_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete cascade
  not valid,
  add constraint work_reports_organization_employee_fkey
  foreign key (organization_id, employee_id)
  references public.organization_members (organization_id, user_id)
  on delete restrict
  not valid;

alter table public.order_assignments
  drop constraint order_assignments_organization_order_fkey;

alter table public.order_assignments
  add constraint order_assignments_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete cascade
  not valid,
  add constraint order_assignments_organization_member_fkey
  foreign key (organization_id, user_id)
  references public.organization_members (organization_id, user_id)
  on delete cascade
  not valid;

alter table public.order_status_history
  add constraint order_status_history_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete cascade
  not valid;

alter table public.order_activities
  add constraint order_activities_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete cascade
  not valid;

alter table public.invoices
  add constraint invoices_organization_customer_fkey
  foreign key (organization_id, customer_id)
  references public.customers (organization_id, id)
  on delete restrict
  not valid,
  add constraint invoices_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete restrict
  not valid,
  add constraint invoices_organization_order_customer_fkey
  foreign key (organization_id, order_id, customer_id)
  references public.orders (organization_id, id, customer_id)
  on delete restrict
  not valid;

alter table public.invoice_items
  add constraint invoice_items_organization_invoice_fkey
  foreign key (organization_id, invoice_id)
  references public.invoices (organization_id, id)
  on delete cascade
  not valid;

alter table public.invoice_payments
  add constraint invoice_payments_organization_invoice_fkey
  foreign key (organization_id, invoice_id)
  references public.invoices (organization_id, id)
  on delete restrict
  not valid;

alter table public.emails
  add constraint emails_organization_customer_fkey
  foreign key (organization_id, customer_id)
  references public.customers (organization_id, id)
  on delete set null (customer_id)
  not valid,
  add constraint emails_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  on delete set null (order_id)
  not valid;

alter table public.email_attachments
  add constraint email_attachments_organization_email_fkey
  foreign key (organization_id, email_id)
  references public.emails (organization_id, id)
  on delete cascade
  not valid;

alter table public.ai_runs
  add constraint ai_runs_organization_email_fkey
  foreign key (organization_id, email_id)
  references public.emails (organization_id, id)
  on delete cascade
  not valid;

alter table public.order_drafts
  add constraint order_drafts_organization_email_fkey
  foreign key (organization_id, email_id)
  references public.emails (organization_id, id)
  on delete cascade
  not valid,
  add constraint order_drafts_organization_ai_run_email_fkey
  foreign key (organization_id, ai_run_id, email_id)
  references public.ai_runs (organization_id, id, email_id)
  on delete restrict
  not valid,
  add constraint order_drafts_organization_customer_fkey
  foreign key (organization_id, customer_id)
  references public.customers (organization_id, id)
  on delete restrict
  not valid,
  add constraint order_drafts_organization_property_fkey
  foreign key (organization_id, property_id)
  references public.properties (organization_id, id)
  on delete restrict
  not valid,
  add constraint order_drafts_organization_property_customer_fkey
  foreign key (organization_id, property_id, customer_id)
  references public.properties (organization_id, id, customer_id)
  on delete restrict
  not valid,
  add constraint order_drafts_organization_created_order_fkey
  foreign key (organization_id, created_order_id)
  references public.orders (organization_id, id)
  on delete set null (created_order_id)
  not valid;

alter table public.offline_order_requests
  add constraint offline_order_requests_organization_created_order_fkey
  foreign key (organization_id, created_order_id)
  references public.orders (organization_id, id)
  on delete set null (created_order_id)
  not valid;

create or replace function public.tenant_entity_reference_exists(
  p_organization_id uuid,
  p_entity_type text,
  p_entity_id uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  case p_entity_type
    when 'organization' then
      return p_entity_id = p_organization_id
        and exists (
          select 1
          from public.organizations o
          where o.id = p_entity_id
        );
    when 'organization_member' then
      return exists (
        select 1
        from public.organization_members m
        where m.id = p_entity_id
          and m.organization_id = p_organization_id
      );
    when 'user' then
      return exists (
        select 1
        from public.organization_members m
        where m.user_id = p_entity_id
          and m.organization_id = p_organization_id
      );
    when 'customer' then
      return exists (
        select 1
        from public.customers c
        where c.id = p_entity_id
          and c.organization_id = p_organization_id
      );
    when 'property' then
      return exists (
        select 1
        from public.properties p
        where p.id = p_entity_id
          and p.organization_id = p_organization_id
      );
    when 'order' then
      return exists (
        select 1
        from public.orders o
        where o.id = p_entity_id
          and o.organization_id = p_organization_id
      );
    when 'order_assignment' then
      return exists (
        select 1
        from public.order_assignments a
        where a.id = p_entity_id
          and a.organization_id = p_organization_id
      );
    when 'order_status_history' then
      return exists (
        select 1
        from public.order_status_history h
        where h.id = p_entity_id
          and h.organization_id = p_organization_id
      );
    when 'document' then
      return exists (
        select 1
        from public.documents d
        where d.id = p_entity_id
          and d.organization_id = p_organization_id
      );
    when 'work_report' then
      return exists (
        select 1
        from public.work_reports w
        where w.id = p_entity_id
          and w.organization_id = p_organization_id
      );
    when 'invoice' then
      return exists (
        select 1
        from public.invoices i
        where i.id = p_entity_id
          and i.organization_id = p_organization_id
      );
    when 'order_activity' then
      return exists (
        select 1
        from public.order_activities a
        where a.id = p_entity_id
          and a.organization_id = p_organization_id
      );
    when 'notification' then
      return exists (
        select 1
        from public.notifications n
        where n.id = p_entity_id
          and n.organization_id = p_organization_id
      );
    when 'audit_log' then
      return exists (
        select 1
        from public.audit_logs a
        where a.id = p_entity_id
          and a.organization_id = p_organization_id
      );
    when 'email' then
      return exists (
        select 1
        from public.emails e
        where e.id = p_entity_id
          and e.organization_id = p_organization_id
      );
    when 'email_attachment' then
      return exists (
        select 1
        from public.email_attachments a
        where a.id = p_entity_id
          and a.organization_id = p_organization_id
      );
    when 'ai_run' then
      return exists (
        select 1
        from public.ai_runs r
        where r.id = p_entity_id
          and r.organization_id = p_organization_id
      );
    when 'order_draft' then
      return exists (
        select 1
        from public.order_drafts d
        where d.id = p_entity_id
          and d.organization_id = p_organization_id
      );
    when 'employee_invitation' then
      return exists (
        select 1
        from public.employee_invitations i
        where i.id = p_entity_id
          and i.organization_id = p_organization_id
      );
    when 'invoice_item' then
      return exists (
        select 1
        from public.invoice_items i
        where i.id = p_entity_id
          and i.organization_id = p_organization_id
      );
    when 'invoice_payment' then
      return exists (
        select 1
        from public.invoice_payments p
        where p.id = p_entity_id
          and p.organization_id = p_organization_id
      );
    when 'offline_order_request' then
      return exists (
        select 1
        from public.offline_order_requests r
        where r.id = p_entity_id
          and r.organization_id = p_organization_id
      );
    when 'email_mailbox' then
      return exists (
        select 1
        from public.email_mailboxes m
        where m.id = p_entity_id
          and m.organization_id = p_organization_id
      );
    when 'role' then
      return exists (
        select 1
        from public.roles r
        where r.id = p_entity_id
      );
    else
      return false;
  end case;
end;
$$;

create or replace function public.validate_tenant_entity_reference()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.entity_id is null then
    return new;
  end if;

  if new.entity_type is null
    or not public.tenant_entity_reference_exists(
      new.organization_id,
      new.entity_type,
      new.entity_id
    )
  then
    raise exception 'Polymorphic entity reference does not belong to this organization'
      using errcode = '23503';
  end if;

  return new;
end;
$$;

revoke all on function public.tenant_entity_reference_exists(uuid, text, uuid)
  from public, anon, authenticated;
revoke all on function public.validate_tenant_entity_reference()
  from public, anon, authenticated;

do $$
begin
  if exists (
    select 1
    from public.notifications n
    where n.entity_id is not null
      and (
        n.entity_type is null
        or not public.tenant_entity_reference_exists(
          n.organization_id,
          n.entity_type,
          n.entity_id
        )
      )
  ) then
    raise exception 'Existing notification entity references violate tenant integrity';
  end if;

  if exists (
    select 1
    from public.audit_logs a
    where a.entity_id is not null
      and not public.tenant_entity_reference_exists(
        a.organization_id,
        a.entity_type,
        a.entity_id
      )
  ) then
    raise exception 'Existing audit log entity references violate tenant integrity';
  end if;
end;
$$;

create trigger notifications_tenant_entity_reference
before insert or update of organization_id, entity_type, entity_id
on public.notifications
for each row execute function public.validate_tenant_entity_reference();

create trigger audit_logs_tenant_entity_reference
before insert or update of organization_id, entity_type, entity_id
on public.audit_logs
for each row execute function public.validate_tenant_entity_reference();

alter table public.properties
  validate constraint properties_organization_customer_fkey;
alter table public.orders
  validate constraint orders_organization_customer_fkey,
  validate constraint orders_organization_property_fkey,
  validate constraint orders_organization_property_customer_fkey;
alter table public.documents
  validate constraint documents_organization_customer_fkey,
  validate constraint documents_organization_property_fkey,
  validate constraint documents_organization_order_fkey;
alter table public.work_reports
  validate constraint work_reports_organization_order_fkey,
  validate constraint work_reports_organization_employee_fkey;
alter table public.order_assignments
  validate constraint order_assignments_organization_order_fkey,
  validate constraint order_assignments_organization_member_fkey;
alter table public.order_status_history
  validate constraint order_status_history_organization_order_fkey;
alter table public.order_activities
  validate constraint order_activities_organization_order_fkey;
alter table public.invoices
  validate constraint invoices_organization_customer_fkey,
  validate constraint invoices_organization_order_fkey,
  validate constraint invoices_organization_order_customer_fkey;
alter table public.invoice_items
  validate constraint invoice_items_organization_invoice_fkey;
alter table public.invoice_payments
  validate constraint invoice_payments_organization_invoice_fkey;
alter table public.emails
  validate constraint emails_organization_customer_fkey,
  validate constraint emails_organization_order_fkey;
alter table public.email_attachments
  validate constraint email_attachments_organization_email_fkey;
alter table public.ai_runs
  validate constraint ai_runs_organization_email_fkey;
alter table public.order_drafts
  validate constraint order_drafts_organization_email_fkey,
  validate constraint order_drafts_organization_ai_run_email_fkey,
  validate constraint order_drafts_organization_customer_fkey,
  validate constraint order_drafts_organization_property_fkey,
  validate constraint order_drafts_organization_property_customer_fkey,
  validate constraint order_drafts_organization_created_order_fkey;
alter table public.offline_order_requests
  validate constraint offline_order_requests_organization_created_order_fkey;
