alter table public.order_drafts
  add column reviewed_analysis jsonb;

create or replace function public.assign_email_review(
  org_uuid uuid,
  draft_uuid uuid,
  customer_uuid uuid,
  property_uuid uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  draft public.order_drafts%rowtype;
  customer_name text;
  property_name text;
begin
  if not public.has_organization_role(org_uuid, array['owner', 'admin']) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  select * into draft from public.order_drafts
  where organization_id = org_uuid and id = draft_uuid and status = 'pending_review'
  for update;
  if not found then
    raise exception 'Entwurf nicht gefunden oder nicht mehr offen' using errcode = 'P0001';
  end if;
  if property_uuid is not null and customer_uuid is null then
    raise exception 'Ein Einsatzort benötigt einen Kunden' using errcode = '22023';
  end if;
  if customer_uuid is not null then
    select name into customer_name from public.customers
    where organization_id = org_uuid and id = customer_uuid and not is_archived for share;
    if not found then
      raise exception 'Kunde nicht aktiv oder nicht gefunden' using errcode = '22023';
    end if;
  end if;
  if property_uuid is not null then
    select name into property_name from public.properties
    where organization_id = org_uuid and id = property_uuid
      and customer_id = customer_uuid and not is_archived for share;
    if not found then
      raise exception 'Einsatzort gehört nicht zum Kunden oder ist nicht aktiv' using errcode = '22023';
    end if;
  end if;
  perform 1 from public.emails
  where organization_id = org_uuid and id = draft.email_id for update;
  if not found then
    raise exception 'E-Mail nicht gefunden' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.emails e join public.orders o
      on o.organization_id = e.organization_id and o.id = e.order_id
    where e.organization_id = org_uuid and e.id = draft.email_id
      and o.customer_id is distinct from customer_uuid
  ) then
    raise exception 'Die E-Mail ist bereits einem Auftrag eines anderen Kunden zugeordnet' using errcode = 'P0001';
  end if;
  update public.order_drafts set customer_id = customer_uuid, property_id = property_uuid
  where organization_id = org_uuid and id = draft.id;
  update public.emails set customer_id = customer_uuid
  where organization_id = org_uuid and id = draft.email_id;
  return jsonb_build_object(
    'emailId', draft.email_id, 'customerId', customer_uuid, 'customerName', customer_name,
    'propertyId', property_uuid, 'propertyName', property_name
  );
end;
$$;

revoke all on function public.assign_email_review(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.assign_email_review(uuid, uuid, uuid, uuid) to authenticated;

create or replace function public.save_email_analysis_review(
  org_uuid uuid,
  draft_uuid uuid,
  run_uuid uuid,
  review_title text,
  review_description text,
  review_priority text,
  review_missing_information text[],
  reviewed jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  draft public.order_drafts%rowtype;
  entry record;
  review_classification text;
begin
  select * into draft from public.order_drafts
  where organization_id = org_uuid and id = draft_uuid and ai_run_id = run_uuid and status = 'pending_review'
  for update;
  if not found or not public.has_organization_role(draft.organization_id, array['owner', 'admin']) then
    raise exception 'Entwurf nicht gefunden oder nicht mehr offen' using errcode = 'P0001';
  end if;
  review_classification := reviewed ->> 'classification';
  if jsonb_typeof(reviewed) <> 'object'
    or not (reviewed ?& array['ai_run_id', 'classification', 'customerName', 'contactName', 'customerPhone', 'customerAddress', 'objectName', 'objectAddress'])
    or reviewed ->> 'ai_run_id' is distinct from run_uuid::text
    or review_classification is null
    or review_classification not in ('new_order', 'reply', 'customer_question', 'invoice', 'advertisement', 'other')
    or review_title is null or length(trim(review_title)) not between 3 and 200
    or review_description is null or length(trim(review_description)) not between 1 and 10000
    or review_priority is null or review_priority not in ('low', 'normal', 'high', 'urgent')
    or review_missing_information is null or cardinality(review_missing_information) > 20
    or exists (select 1 from unnest(review_missing_information) item where item is null or length(trim(item)) not between 1 and 200)
  then
    raise exception 'Ungültige Prüfdaten' using errcode = '22023';
  end if;
  for entry in select * from jsonb_each(reviewed) loop
    if entry.key not in ('ai_run_id', 'classification', 'customerName', 'contactName', 'customerPhone', 'customerAddress', 'objectName', 'objectAddress')
      or jsonb_typeof(entry.value) not in ('string', 'null')
      or (jsonb_typeof(entry.value) = 'string' and length(entry.value #>> '{}') > 300)
    then
      raise exception 'Ungültige erkannte Angaben' using errcode = '22023';
    end if;
  end loop;

  update public.order_drafts
  set title = trim(review_title), description = trim(review_description),
      priority = review_priority::public.order_priority,
      missing_information = review_missing_information,
      reviewed_analysis = reviewed,
      auto_create_eligible = false
  where id = draft.id and organization_id = draft.organization_id;
  update public.emails set classification = review_classification
  where id = draft.email_id and organization_id = draft.organization_id;
  return draft.email_id;
end;
$$;

revoke all on function public.save_email_analysis_review(uuid, uuid, uuid, text, text, text, text[], jsonb) from public, anon;
grant execute on function public.save_email_analysis_review(uuid, uuid, uuid, text, text, text, text[], jsonb) to authenticated;

create or replace function public.require_new_order_analysis_for_draft()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.status = 'created' and old.status is distinct from new.status
    and not exists (
      select 1 from public.ai_runs r
      where r.id = new.ai_run_id
        and r.organization_id = new.organization_id
        and r.email_id = new.email_id
        and coalesce(
          case when new.reviewed_analysis ->> 'ai_run_id' = r.id::text
            then new.reviewed_analysis ->> 'classification' end,
          r.output_json ->> 'classification'
        ) = 'new_order'
    )
  then
    raise exception 'Only a new-order analysis can create an order';
  end if;
  return new;
end;
$$;
