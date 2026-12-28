-- Replace policies that recursively read profiles with a narrow SECURITY DEFINER predicate.
-- This preserves RLS while avoiding self-recursive profile-policy evaluation.

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and lower(trim(p.role)) = 'admin'
      and p.account_status = 'active'
      and p.is_active is distinct from false
      and p.deleted_at is null
  );
$$;

revoke all on function public.is_active_admin() from public, anon;
grant execute on function public.is_active_admin() to authenticated;

-- Profile reads stay self-only. Account lifecycle and role changes are guarded by
-- the existing prevent_self_managed_profile_security_changes trigger.
drop policy if exists "Admins can manage profiles" on public.profiles;
drop policy if exists "Users can update safe own profile fields" on public.profiles;
create policy "Users can update safe own profile fields"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Catalog management policies use the non-recursive admin predicate.
drop policy if exists "Admins can manage categories" on public.categories;
create policy "Admins can manage categories"
  on public.categories for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products"
  on public.products for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- Customer and administrator order access.
drop policy if exists "Users can manage their own orders" on public.orders;
drop policy if exists "Customers can read their own orders" on public.orders;
drop policy if exists "Admins can manage all orders" on public.orders;
create policy "Customers can read their own orders"
  on public.orders for select to authenticated
  using (auth.uid() = user_id or public.is_active_admin());
create policy "Admins can manage all orders"
  on public.orders for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Users can manage their own order items" on public.order_items;
create policy "Users can manage their own order items"
  on public.order_items for all to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or public.is_active_admin())
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or public.is_active_admin())
    )
  );

drop policy if exists "Users can manage their own payments" on public.payments;
create policy "Users can manage their own payments"
  on public.payments for all to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or public.is_active_admin())
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or public.is_active_admin())
    )
  );

-- Administration policies for management tables.
drop policy if exists "Admins can manage inventory" on public.inventory;
create policy "Admins can manage inventory"
  on public.inventory for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can read inventory movements" on public.inventory_movements;
create policy "Admins can read inventory movements"
  on public.inventory_movements for select to authenticated
  using (public.is_active_admin());

drop policy if exists "Admins can read inventory reservations" on public.inventory_reservations;
create policy "Admins can read inventory reservations"
  on public.inventory_reservations for select to authenticated
  using (public.is_active_admin());

drop policy if exists "Admins can manage customers" on public.customers;
create policy "Admins can manage customers"
  on public.customers for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can manage site settings" on public.site_settings;
create policy "Admins can manage site settings"
  on public.site_settings for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can manage site configuration" on public.site_configuration;
create policy "Admins can manage site configuration"
  on public.site_configuration for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can manage customer requests" on public.customer_requests;
create policy "Admins can manage customer requests"
  on public.customer_requests for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can manage customer invitations" on public.customer_invitations;
create policy "Admins can manage customer invitations"
  on public.customer_invitations for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can read activity logs" on public.account_activity_logs;
create policy "Admins can read activity logs"
  on public.account_activity_logs for select to authenticated
  using (public.is_active_admin());

drop policy if exists "Only trusted server writes activity logs" on public.account_activity_logs;
create policy "Only trusted server writes activity logs"
  on public.account_activity_logs for insert to authenticated
  with check (public.is_active_admin());

drop policy if exists "Admins can manage order activity" on public.order_activity;
create policy "Admins can manage order activity"
  on public.order_activity for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can moderate reviews" on public.reviews;
create policy "Admins can moderate reviews"
  on public.reviews for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- Replace storage policies too; their old profile subqueries recurse through RLS.
drop policy if exists "Admins can upload settings images" on storage.objects;
create policy "Admins can upload settings images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'settings'
    and public.is_active_admin()
  );

drop policy if exists "Admins can replace settings images" on storage.objects;
create policy "Admins can replace settings images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'settings'
    and public.is_active_admin()
  )
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'settings'
    and public.is_active_admin()
  );

drop policy if exists "Admins can delete settings images" on storage.objects;
create policy "Admins can delete settings images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'settings'
    and public.is_active_admin()
  );
