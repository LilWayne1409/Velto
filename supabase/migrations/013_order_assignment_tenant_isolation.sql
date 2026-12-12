alter table public.orders
  add constraint orders_organization_id_id_key unique (organization_id, id);

alter table public.order_assignments
  add constraint order_assignments_organization_order_fkey
  foreign key (organization_id, order_id)
  references public.orders (organization_id, id)
  not valid;

drop policy if exists "orders tenant select" on public.orders;
create policy "orders tenant select" on public.orders
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or (
    public.is_organization_member(organization_id)
    and exists (
      select 1
      from public.order_assignments a
      where a.organization_id = orders.organization_id
        and a.order_id = orders.id
        and a.user_id = auth.uid()
    )
  )
);

drop policy if exists "orders tenant admin update" on public.orders;
create policy "orders tenant admin update" on public.orders
for update using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or (
    public.is_organization_member(organization_id)
    and exists (
      select 1
      from public.order_assignments a
      where a.organization_id = orders.organization_id
        and a.order_id = orders.id
        and a.user_id = auth.uid()
    )
  )
)
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or (
    public.is_organization_member(organization_id)
    and exists (
      select 1
      from public.order_assignments a
      where a.organization_id = orders.organization_id
        and a.order_id = orders.id
        and a.user_id = auth.uid()
    )
  )
);

drop policy if exists "assignments tenant select" on public.order_assignments;
create policy "assignments tenant select" on public.order_assignments
for select using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  or (
    user_id = auth.uid()
    and public.is_organization_member(organization_id)
  )
);

drop policy if exists "assignments tenant admin manage" on public.order_assignments;
create policy "assignments tenant admin manage" on public.order_assignments
for all using (
  public.has_organization_role(organization_id, array['owner', 'admin'])
)
with check (
  public.has_organization_role(organization_id, array['owner', 'admin'])
  and exists (
    select 1
    from public.organization_members m
    where m.organization_id = order_assignments.organization_id
      and m.user_id = order_assignments.user_id
      and m.is_active
  )
);
