alter table public.work_reports
  add column findings text
  check (char_length(findings) <= 5000);
