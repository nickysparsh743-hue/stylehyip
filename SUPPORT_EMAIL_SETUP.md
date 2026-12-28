# Customer support setup

## Database

Apply `database/migrations/016_customer_support.sql` after the existing migrations. It creates the support enquiry queue, admin-only internal messages, hashed rate-limit records, editable FAQs, category-specific email templates, and non-secret email preferences. Public customers can only read active FAQ entries; enquiry records, notes, and email settings are not available through public database policies.

The contact page and support APIs require this migration to be applied before deployment. Do not test it against production customer records.

## Resend

The application already uses `RESEND_API_KEY` and `CONTACT_ADMIN_EMAIL` server-side. Add the sender address to the server environment:

- `RESEND_FROM_EMAIL` — a sender identity verified for the Resend account, e.g. `Step Into Style <support@your-verified-domain.example>`.
- `CONTACT_ADMIN_EMAIL` — fallback administrator notification recipient. It may also be overridden in Admin → Support Email Templates.

Keep both Resend configuration variables server-only; do not prefix them with `NEXT_PUBLIC_`, write them to Supabase, or expose them in browser settings. Resend must allow delivery to the customer recipient; verify the sending domain and account before enabling the live contact form.

Admin email notifications and customer acknowledgements are sent after the enquiry is stored. If email delivery fails, the API reports the failure (not success), preserves the enquiry reference, records delivery status, and lets a retry with the same form submission key continue without creating a second enquiry.

## Business configuration

- Configure shipping details in Admin → Site Settings → Shipping. Blank values deliberately show safe placeholders rather than fabricated policy.
- Configure the WhatsApp number in Admin → Site Settings → Contact. The existing `NEXT_PUBLIC_WHATSAPP_NUMBER` is only a fallback when a site setting is blank.
- Manage active questions and answers in Admin → Help Center FAQs.
- Manage notification recipients, acknowledgement settings, category templates, and response guidance in Admin → Support Email Templates.
- Attachments are not enabled because the existing application has no secure support-upload flow.

The public contact endpoint enforces a database-backed limit of five submissions per client address per 15 minutes, stores only a keyed hash of the address, uses a honeypot, validates on server and client, and requires a UUID idempotency key.

## Payment and M-Pesa enquiries

Customers should select **Payment and M-Pesa issues** and provide their order number when available. For a deducted payment that is not confirmed, support can use the enquiry reference and order number to review the payment status. A customer-provided M-Pesa transaction code is a claim only; administrators must verify it against trusted merchant records before approving a manual payment. Never ask customers for an M-Pesa PIN, password, or one-time code. See [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md) for Daraja configuration and manual-review procedures.
