grant select (
  id, organization_id, from_address, subject, text_body, classification,
  customer_id, order_id
) on public.emails to service_role;

grant update (processing_status, processing_error, classification, customer_id)
on public.emails to service_role;

grant select (id, organization_id, name, email, is_archived)
on public.customers to service_role;

grant select (id, organization_id, customer_id, name, address, is_archived)
on public.properties to service_role;

grant select (id, organization_id, email_id)
on public.ai_runs to service_role;

grant insert (
  organization_id, email_id, provider_id, model, prompt_version,
  input_sha256, status, output_json, validation_error, created_by
) on public.ai_runs to service_role;

grant update (status, validation_error)
on public.ai_runs to service_role;

grant select (id, organization_id, email_id, status, created_order_id)
on public.order_drafts to service_role;

grant insert (
  organization_id, email_id, ai_run_id, customer_id, property_id, title,
  description, priority, missing_information, confidence, auto_create_eligible,
  policy_checks, status, approved_by, approved_at, rejected_by, rejected_at,
  created_order_id
) on public.order_drafts to service_role;

grant update (
  organization_id, email_id, ai_run_id, customer_id, property_id, title,
  description, priority, missing_information, confidence, auto_create_eligible,
  policy_checks, status, approved_by, approved_at, rejected_by, rejected_at,
  created_order_id
) on public.order_drafts to service_role;
