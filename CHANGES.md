# Changes Made

## Authentication and account security

- Added secure account activation, password reset/change workflows, and account-security checks.
- Added administrative user, invitation, customer-request, activity, customer, order, and inventory management routes and pages.
- Preserved RLS and added a non-recursive active-admin predicate and policy migration (`012_fix_admin_rls_recursion.sql`).
- Centralized active-admin verification and improved server-only Supabase credential diagnostics.

## Catalog and storefront

- Restored visitor catalog reads through the public authenticated Supabase client; invalid admin credentials no longer turn catalog errors into empty lists.
- Corrected category-filtered product queries and category-slug detail lookup; kept published product/category links slug-based.
- Added explicit shop API error and empty-catalog states.
- Added product/category SEO metadata fields, sitemap/robots support, analytics events, and a product-image fallback.

## Commerce and operations

- Added inventory management and product deletion migrations, M-Pesa/order workflows, notifications, and site configuration support.
- Hardened STK acceptance and callbacks, added stored-ID Daraja STK Query reconciliation, duplicate-charge guards, and customer manual-reference submission with an administrator verification queue (`013_mpesa_reconciliation_and_manual_review.sql`).
- Added payment/order timeline states and audit records; manual reference submissions do not become paid until an administrator verifies merchant records.
- Updated customer-facing and admin pages to use the account, inventory, and order-management APIs.
- Added Playwright route/authorization coverage and a legal-content sanitization unit test.

## Validation

- `npm test`: passed (1 test).
- `npm run test:e2e`: passed (46 tests).
- Added offline STK response, callback idempotency/matching, reference validation, and migration security-contract tests.
- `npm run lint`: passed with 0 errors; 2 image-optimization warnings remain.
- `npm run build`: passed, including Next.js TypeScript validation.
- Local read-only Supabase checks and storefront smoke tests passed. Authenticated admin verification is pending: the configured server-only service-role key returned HTTP 401, and migrations through `012_fix_admin_rls_recursion.sql` must be applied to the target database. No production data was modified.

## Deployment follow-up

1. Set a valid `SUPABASE_SERVICE_ROLE_KEY` for the configured Supabase project in local/deployment secrets; never commit or share the key.
2. Apply migrations `001`–`012` in numeric order (only apply unapplied migrations).
3. Re-run authenticated admin API and admin-page tests after deployment configuration is corrected.

## Suggested commit message

`Harden account flows, catalog routing, and Supabase RLS`
