begin;

select plan(1);

select is_empty(
  $$
    select required.table_name, required.privilege, column_name
    from (values
      ('emails', 'SELECT', array[
        'id', 'organization_id', 'from_address', 'subject', 'text_body',
        'classification', 'customer_id', 'order_id'
      ]),
      ('emails', 'UPDATE', array[
        'processing_status', 'processing_error', 'classification', 'customer_id'
      ]),
      ('customers', 'SELECT', array[
        'id', 'organization_id', 'name', 'email', 'is_archived'
      ]),
      ('properties', 'SELECT', array[
        'id', 'organization_id', 'customer_id', 'name', 'address', 'is_archived'
      ]),
      ('ai_runs', 'SELECT', array['id', 'organization_id', 'email_id']),
      ('ai_runs', 'INSERT', array[
        'organization_id', 'email_id', 'provider_id', 'model', 'prompt_version',
        'input_sha256', 'status', 'output_json', 'validation_error', 'created_by'
      ]),
      ('ai_runs', 'UPDATE', array['status', 'validation_error']),
      ('order_drafts', 'SELECT', array[
        'id', 'organization_id', 'email_id', 'status', 'created_order_id'
      ]),
      ('order_drafts', 'INSERT', array[
        'organization_id', 'email_id', 'ai_run_id', 'customer_id', 'property_id',
        'title', 'description', 'priority', 'missing_information', 'confidence',
        'auto_create_eligible', 'policy_checks', 'status', 'approved_by',
        'approved_at', 'rejected_by', 'rejected_at', 'created_order_id'
      ]),
      ('order_drafts', 'UPDATE', array[
        'organization_id', 'email_id', 'ai_run_id', 'customer_id', 'property_id',
        'title', 'description', 'priority', 'missing_information', 'confidence',
        'auto_create_eligible', 'policy_checks', 'status', 'approved_by',
        'approved_at', 'rejected_by', 'rejected_at', 'created_order_id'
      ])
    ) as required(table_name, privilege, columns)
    cross join lateral unnest(required.columns) as c(column_name)
    where not has_column_privilege(
      'service_role', format('public.%I', required.table_name),
      column_name, required.privilege
    )
  $$,
  'Service role has the column privileges required by the AI workflow'
);

select * from finish();

rollback;
