# Stylehyip password management and account activation

## Deploy the database change

Apply `database/migrations/009_secure_customer_activation.sql` after migrations 001–008 in the Supabase SQL Editor. Do not edit or remove the existing Row Level Security policies manually. The migration:

- Makes newly created Auth profiles `customer`, inactive, and `pending_verification`, regardless of user-supplied Auth metadata.
- Removes the trigger that accepted invitations merely when an Auth user was created.
- Restricts self-created profiles to pending customers and blocks self-updates to roles/account lifecycle fields.
- Leaves existing customer and administrator profile roles intact.

The app marks an invitation accepted and the profile active only after a currently pending, unexpired invitation has been validated and a password has been set.

Existing profile roles are intentionally not rewritten by this migration. Before production rollout, audit every current administrator against your trusted admin roster and demote any unrecognized `profiles.role = 'admin'` row through an authenticated administrator procedure. This is necessary because roles created before the migration cannot be safely distinguished from legitimate admins based only on old Auth metadata.

Audit the current roster in the Supabase SQL Editor:

```sql
select p.id, p.full_name, u.email, p.role, p.account_status,
       u.raw_user_meta_data->>'role' as old_auth_metadata_role
from public.profiles p
join auth.users u on u.id = p.id
where lower(trim(p.role)) = 'admin'
order by p.created_at;
```

Confirm every row against your trusted administrator list. Do not treat `old_auth_metadata_role` as proof of authorization.

## Supabase Auth dashboard

1. In **Authentication → Providers → Email**, keep email/password enabled. Turn off public self-service account signup if it is not intentionally offered. Admin API invitations continue to be the onboarding path.
2. In **Authentication → URL Configuration**, set the production Site URL and allow the exact callback paths for each environment, for example:
   - `http://localhost:3000/auth/confirm`
   - `https://YOUR_PRODUCTION_DOMAIN/auth/confirm`
   - Add deployed Vercel Preview callback URLs only if previews need to send real test emails.
3. Set the email OTP/link expiry to a short operational value (15–60 minutes). The app additionally expires its password-flow cookie after 15 minutes and checks the invitation's seven-day database expiry.
4. Configure production SMTP under **Authentication → SMTP Settings**. Verify the sender domain and SPF/DKIM/DMARC records with the email provider. Supabase's default shared sender is not appropriate for production volume/deliverability.
5. In **Authentication → Email Templates**, update **Invite user** using [invite.html](supabase/email-templates/invite.html) and **Reset password** using [password-recovery.html](supabase/email-templates/password-recovery.html). Preserve the template substitutions; do not log or forward `TokenHash` links.
6. In Auth email notifications, enable the password-changed security email and use [password-changed.html](supabase/email-templates/password-changed.html) if the dashboard exposes that notification template. Supabase controls this notification; the application never sends or stores a password.

The invite and recovery templates link to `/auth/confirm` with a one-time Supabase token hash. The callback verifies the token with Supabase Auth, checks the invitation against the database, and issues a short-lived HttpOnly app cookie. Do not replace these callback links with an unverified redirect directly to `/update-password`.

## Vercel settings

Set these server/client variables in each Vercel environment as appropriate:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; never prefix it with `NEXT_PUBLIC_`)
- `NEXT_PUBLIC_SITE_URL` (the public origin for that deployment, without a trailing slash)

Add the same callback URL to the Supabase allow list. Never commit `.env.local` or paste secret values into support logs.

## Manual verification after deployment

Use a dedicated non-production test email and verify the full loop:

1. Submit an account request; confirm no Auth user is created and login fails.
2. Approve the request in Admin → Customer Requests; confirm one pending invitation and one activation email.
3. Open the link once, set a password, and confirm the invitation becomes accepted and the profile becomes active. Confirm a second use and expired/cancelled links fail.
4. Sign in, request recovery, and use the recovery email to set a new password. Confirm an unknown email receives the same browser success message.
5. Change the password in Profile → Change password with both an incorrect and correct current password.
6. Confirm the admin customer detail shows activation, password-setup, and email-verification state, and admin actions send only email links. Confirm no admin endpoint accepts a password value or exposes a password.
7. Call admin APIs without an admin session and as a customer; confirm they return 401/403. Attempt direct profile changes to `role`, `account_status`, and `is_active` with the customer session; confirm RLS/trigger rejects them.

Email delivery, database migrations, and the complete account lifecycle must be verified against the actual Supabase project; local lint/build cannot test dashboard SMTP or live Auth tokens.
