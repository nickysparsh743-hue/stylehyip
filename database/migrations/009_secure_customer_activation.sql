-- Trust only database-managed invitation records for activation and role assignment.
-- Auth user metadata is customer-supplied and must never grant roles or active status.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (
    id, full_name, phone, role, account_status, is_active, invited_at, last_login_at
  ) values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'phone',
    'customer',
    'pending_verification',
    false,
    now(),
    null
  )
  on conflict (id) do update set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    phone = coalesce(excluded.phone, public.profiles.phone),
    updated_at = now();
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

-- Do not mark an invitation accepted merely because Auth created or confirmed a user.
-- The application accepts it only after a valid, unexpired invitation sets a password.
drop trigger if exists on_auth_user_accept_invitation on auth.users;
drop function if exists public.mark_customer_invitation_accepted();

-- Authenticated users may not manufacture an active profile through the self-insert policy.
drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own pending profile"
  on public.profiles for insert to authenticated
  with check (
    auth.uid() = id
    and role = 'customer'
    and account_status = 'pending_verification'
    and is_active = false
    and account_status_reason is null
    and account_status_until is null
    and ban_reason is null
    and admin_note is null
    and last_login_at is null
    and deleted_at is null
  );

-- Defense in depth: a customer may edit their contact details, never authorization or lifecycle fields.
create or replace function public.prevent_self_managed_profile_security_changes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() = old.id and coalesce(auth.role(), '') <> 'service_role' then
    if new.role is distinct from old.role
      or new.account_status is distinct from old.account_status
      or new.account_status_reason is distinct from old.account_status_reason
      or new.account_status_until is distinct from old.account_status_until
      or new.ban_reason is distinct from old.ban_reason
      or new.admin_note is distinct from old.admin_note
      or new.last_login_at is distinct from old.last_login_at
      or new.deleted_at is distinct from old.deleted_at
      or new.invited_at is distinct from old.invited_at
      or new.is_active is distinct from old.is_active then
      raise exception 'Account security fields are managed by the store.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_self_managed_profile_security_changes on public.profiles;
create trigger prevent_self_managed_profile_security_changes
  before update on public.profiles
  for each row execute function public.prevent_self_managed_profile_security_changes();
