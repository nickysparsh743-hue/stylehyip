# M-Pesa payments setup

This guide covers the Stylehyip checkout, Safaricom Daraja STK Push, callback reconciliation, and administrator review of customer-submitted M-Pesa references. Apply payment changes to a staging Supabase project first; never test with real customer orders or production credentials.

## Payment flow

1. The customer selects **Checkout & Pay** and submits contact and delivery details.
2. The application creates an order through `POST /api/checkout`. Order creation is idempotent and reserves inventory.
3. The customer continues at `/checkout/payment/[orderId]`; the server normalizes the payer phone and starts one stored STK Push attempt per order.
4. The customer approves or declines the Safaricom prompt. The application checks status through STK Query and accepts Daraja callbacks at `/api/payments/mpesa/callback`.
5. Payment settlement is server-side only. A payment is not considered successful merely because an STK request was accepted or a customer submitted an M-Pesa reference.
6. If a customer says funds were deducted but automated verification remains unresolved, they may submit the transaction reference for administrator review. Admins must verify the transaction against trusted merchant M-Pesa records before approval.

The checkout also offers a WhatsApp order inquiry. That path prepares an inquiry and does not create or charge an order.

## Required environment

Use separate Daraja credentials and Supabase projects for local/staging and production. Set the following in the server environment (local development uses the ignored `.env.local` file):

```env
# Public site origin; use the deployed HTTPS origin in production.
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Supabase project access. The service-role key is server-only.
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY

# Safaricom Daraja. Keep every value below server-only.
MPESA_ENV=sandbox
MPESA_CONSUMER_KEY=YOUR_DARAJA_CONSUMER_KEY
MPESA_CONSUMER_SECRET=YOUR_DARAJA_CONSUMER_SECRET
MPESA_SHORTCODE=YOUR_DARAJA_SHORTCODE
MPESA_PASSKEY=YOUR_DARAJA_PASSKEY
MPESA_CALLBACK_URL=https://YOUR_PUBLIC_HOST/api/payments/mpesa/callback
```

- `MPESA_ENV` selects the Daraja host: `sandbox` or `production`.
- The consumer key and secret come from the Daraja app for the selected environment.
- Use the matching business shortcode and passkey for that same environment.
- `MPESA_CALLBACK_URL` is the preferred callback variable. The application also accepts the legacy `NEXT_PUBLIC_MPESA_CALLBACK_URL` as a fallback; do not use the public-prefixed fallback for a secret or credential.
- If no callback variable is set, the app derives the callback path from `NEXT_PUBLIC_SITE_URL`. That is useful for local configuration but not enough to make a local address reachable by Safaricom.
- Restart the local server or redeploy after changing environment settings.

### Credential safety

Never add consumer keys, consumer secrets, passkeys, service-role keys, or other credentials to `NEXT_PUBLIC_*`, browser code, Git, screenshots, support tickets, or logs. Keep `.env.local` ignored. Do not copy real values into this guide or `.env.example`.

The local environment currently defines names with the `NEXT_PUBLIC_MPESA_` prefix for consumer credentials and passkey. I did not inspect their values. Privately verify whether any are populated, remove those public-prefixed entries, and rotate any real Daraja credentials that may have been exposed. The application reads the server-only `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, and `MPESA_PASSKEY` variables.

## Supabase migrations

Apply numbered migrations once, in ascending order, using the repository’s migration files as the authoritative upgrade path. The current sequence is `001` through `016`; the payment and supporting changes include:

- `002_add_mpesa_tracking_to_payments.sql` and `003_separate_checkout_and_payments.sql` — payment tracking and checkout/payment separation.
- `007_order_management.sql` — order lifecycle and inventory reservation functions.
- `013_mpesa_reconciliation_and_manual_review.sql` — stored STK attempts, reconciliation RPCs, unique request/receipt indexes, and manual reference review.
- `014_notification_reliability.sql` — reliable payment/order notifications.
- `015_secure_mpesa_verification.sql` — service-only payment operations, payment RLS hardening, and verified-settlement constraints.
- `016_customer_support.sql` — contact enquiry persistence and the support queue used for payment-related support.

For a new database, review `src/lib/supabase/schema.sql` first, then apply migrations in order. For an existing project, do not re-run older migrations blindly; verify the project’s current schema and apply only pending migrations.

### Preflight migration 013

Migration 013 intentionally fails if duplicate transaction identifiers, successful receipts, or unresolved active attempts exist. Inspect them before applying; reconcile conflicts without deleting payment history:

```sql
select checkout_request_id, count(*)
from public.payments
where checkout_request_id is not null
group by checkout_request_id
having count(*) > 1;

select merchant_request_id, count(*)
from public.payments
where merchant_request_id is not null
group by merchant_request_id
having count(*) > 1;

select upper(btrim(mpesa_receipt_number)), count(*)
from public.payments
where mpesa_receipt_number is not null and status in ('paid', 'successful')
group by upper(btrim(mpesa_receipt_number))
having count(*) > 1;

select order_id, count(*)
from public.payments
where status in ('initiating', 'pending', 'no_response')
group by order_id
having count(*) > 1;
```

## Callback configuration

Configure the exact public callback URL in the deployment environment and the Daraja application settings:

```text
https://YOUR_PRODUCTION_DOMAIN/api/payments/mpesa/callback
```

Requirements:

- Production callbacks must use HTTPS and be reachable from the public internet. A localhost URL, private IP, VPN-only hostname, or development machine is not reachable by Daraja.
- For sandbox callback tests, use a temporary public HTTPS tunnel or a staging deployment. Configure the tunnel’s current URL in both places and update it if it changes.
- The legacy `/api/mpesa/callback` alias remains available, but new configuration should use `/api/payments/mpesa/callback`.
- The application validates the callback URL’s format and protocol; operators must separately verify public reachability and the Daraja app configuration.
- Do not disable callback validation, payment RLS, or database verification constraints to work around a callback problem.

## Sandbox and production rollout

### Sandbox

1. Set `MPESA_ENV=sandbox` and use sandbox Daraja app credentials and the matching test shortcode/passkey.
2. Set `NEXT_PUBLIC_SITE_URL` to the local/staging origin used by the application.
3. Set `MPESA_CALLBACK_URL` to a public HTTPS tunnel or staging endpoint, not `localhost`.
4. Apply the required Supabase migrations to a non-production project.
5. Place a test order using a test customer and test products; verify the STK prompt, callback, order status, and stored receipt.
6. Verify failure, cancellation, timeout, pending, and delayed-callback cases using the unit/E2E tests. Do not send real customer emails or use live payment details as test fixtures.

### Production

1. Confirm the Daraja production app is approved and the shortcode/passkey correspond to the business account.
2. Set `MPESA_ENV=production`, production credentials, and the production HTTPS callback URL in the hosting provider’s server-side environment settings.
3. Confirm all database migrations are applied and RLS policies/functions are present.
4. Deploy, then complete a controlled low-value test using an authorized internal test order and the business’s approved process.
5. Monitor callback and reconciliation health without logging full credentials, customer phone numbers, or payment payloads.

## Pending payments and manual reference review

- A delayed or missing Daraja response remains pending/unresolved; it is not proof that payment failed. The customer should not initiate another payment while the application reports that the first attempt is being reconciled.
- A customer-entered M-Pesa reference is only a claim. It does not automatically settle the order.
- Admins review submissions in **Admin → Manual M-Pesa Review** and must compare the reference, amount, and transaction with trusted merchant records. Record the required evidence note when approving; provide a clear reason when rejecting.
- A verified receipt, expected order amount, and verification timestamp are required for successful M-Pesa settlement. Database RLS and server-side RPCs prevent direct customer payment-table updates.
- If a verified payment arrives after an order was cancelled, the order requires administrator resolution rather than an automatic retry or silent restoration.

## Validation and troubleshooting

Run the local checks:

```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

The unit suite covers Daraja response contracts, callback matching, reconciliation, idempotency, migration security, and customer-safe payment projections. Playwright tests cover checkout/payment UI paths with mocked responses; they do not replace a controlled Daraja sandbox transaction. The project uses JavaScript; `npm run build` runs Next.js type validation, and there is no separate TypeScript-check script.

Common checks:

- **Missing credentials/configuration:** confirm server-side variable names exactly match this guide and restart/redeploy.
- **Daraja authentication or STK rejection:** confirm environment, consumer key/secret, shortcode, passkey, and payer phone normalization all match.
- **Callback does not arrive:** check HTTPS reachability, exact URL registration, tunnel uptime, deployment logs, and the stored checkout/merchant request IDs.
- **Order remains pending:** allow reconciliation to query Daraja; do not mark the order paid manually or ask the customer to retry prematurely.
- **Reference already used or awaiting review:** check the existing payment and manual-review queue; never clear payment rows to bypass uniqueness constraints.
- **Migration reports duplicate values:** run the read-only preflight queries above and reconcile records with the merchant; do not drop unique indexes or delete history as a shortcut.

Keep operational logs free of consumer credentials, service-role keys, M-Pesa PINs, one-time codes, and full customer payment data.

## Related documentation

- [SUPABASE_SITE_SETUP.md](SUPABASE_SITE_SETUP.md) — Supabase project, authentication, RLS, storage, and deployment setup.
- [SUPPORT_EMAIL_SETUP.md](SUPPORT_EMAIL_SETUP.md) — customer support enquiries and Resend delivery setup.
- [SUPABASE_NOTIFICATIONS.md](SUPABASE_NOTIFICATIONS.md) — payment/order notifications and scheduled cleanup.
