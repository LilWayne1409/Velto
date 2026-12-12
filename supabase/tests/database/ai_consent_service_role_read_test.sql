begin;

select plan(2);

select ok(
  has_column_privilege('service_role', 'public.organizations', 'id', 'select'),
  'Service role can filter organizations by id'
);

select ok(
  has_column_privilege('service_role', 'public.organizations', 'external_ai_processing_consent', 'select'),
  'Service role can read organization AI consent'
);

select * from finish();

rollback;
