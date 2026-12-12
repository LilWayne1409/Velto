alter table public.organizations
  add column external_work_report_ai_consent boolean not null default false,
  add column external_work_report_ai_consent_at timestamptz,
  add column external_work_report_ai_consent_by uuid references auth.users(id) on delete set null;

alter table public.organizations
  add constraint organizations_work_report_ai_consent_metadata_check
  check (
    (not external_work_report_ai_consent
      and external_work_report_ai_consent_at is null
      and external_work_report_ai_consent_by is null)
    or (external_work_report_ai_consent
      and external_work_report_ai_consent_at is not null)
  );
