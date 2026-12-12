grant usage on schema public to authenticated;

grant select, update on public.organizations to authenticated;
grant select on public.roles to authenticated;
grant select, insert, update, delete on public.organization_members to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.properties to authenticated;
grant select, insert, update on public.orders to authenticated;
grant select, insert, update, delete on public.order_assignments to authenticated;
grant select, insert on public.order_status_history to authenticated;
grant select, insert on public.documents to authenticated;
grant select, insert, update on public.work_reports to authenticated;
grant select, insert, update, delete on public.invoices to authenticated;
grant select, insert on public.order_activities to authenticated;
grant select, insert, update on public.notifications to authenticated;
grant select on public.audit_logs to authenticated;

drop policy if exists "members read own membership"
on public.organization_members;

create policy "members read own membership"
on public.organization_members
for select to authenticated
using (user_id = (select auth.uid()));
