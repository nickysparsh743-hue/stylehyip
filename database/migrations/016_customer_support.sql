-- Customer support, enquiry workflow, editable FAQs, and category-specific email templates.
-- Public enquiry writes are handled by a validated server route; no anonymous row access is granted.

create table if not exists public.support_enquiries (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique,
  idempotency_key uuid not null unique,
  full_name text not null,
  email text not null,
  phone text,
  category text not null check (category in (
    'general', 'order', 'payment_mpesa', 'shipping', 'returns_refunds',
    'product', 'account', 'complaint', 'technical', 'other'
  )),
  order_number text,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in (
    'new', 'open', 'in_progress', 'awaiting_customer_response', 'resolved', 'closed'
  )),
  assigned_to uuid references public.profiles(id) on delete set null,
  admin_email_status text not null default 'pending' check (admin_email_status in ('pending', 'sent', 'failed', 'disabled')),
  customer_email_status text not null default 'pending' check (customer_email_status in ('pending', 'sent', 'failed', 'disabled')),
  admin_email_id text,
  customer_email_id text,
  email_error text,
  email_processing_started_at timestamptz,
  source_ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_enquiries_created on public.support_enquiries(created_at desc);
create index if not exists idx_support_enquiries_status_created on public.support_enquiries(status, created_at desc);
create index if not exists idx_support_enquiries_category_created on public.support_enquiries(category, created_at desc);
create index if not exists idx_support_enquiries_email on public.support_enquiries(email);
create index if not exists idx_support_enquiries_assignee on public.support_enquiries(assigned_to, status);

create table if not exists public.support_enquiry_messages (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.support_enquiries(id) on delete cascade,
  admin_id uuid references public.profiles(id) on delete set null,
  visibility text not null check (visibility in ('internal', 'customer')),
  body text not null,
  email_status text check (email_status in ('pending', 'sent', 'failed')),
  provider_email_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_support_enquiry_messages_enquiry on public.support_enquiry_messages(enquiry_id, created_at);

create table if not exists public.support_submission_attempts (
  id bigint generated always as identity primary key,
  source_ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_support_submission_attempts_ip_created on public.support_submission_attempts(source_ip_hash, created_at desc);
create index if not exists idx_support_submission_attempts_created on public.support_submission_attempts(created_at);

create table if not exists public.support_faq_entries (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('orders', 'payments', 'shipping', 'returns', 'products', 'accounts', 'general')),
  question text not null,
  answer text not null default '',
  related_questions uuid[] not null default '{}',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(category, question)
);
create index if not exists idx_support_faq_active_category_order on public.support_faq_entries(is_active, category, sort_order);

create table if not exists public.support_email_templates (
  id uuid primary key default gen_random_uuid(),
  category text not null unique check (category in (
    'general', 'order', 'payment_mpesa', 'shipping', 'returns_refunds',
    'product', 'account', 'complaint', 'technical', 'other'
  )),
  admin_subject text not null,
  admin_body text not null,
  customer_subject text not null,
  customer_body text not null,
  admin_enabled boolean not null default true,
  customer_enabled boolean not null default true,
  expected_response text not null default 'Our support team will respond as soon as possible.',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

create table if not exists public.support_email_settings (
  id smallint primary key default 1 check (id = 1),
  admin_notification_email text,
  customer_acknowledgement_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
insert into public.support_email_settings (id) values (1) on conflict (id) do nothing;

alter table public.support_enquiries enable row level security;
alter table public.support_enquiry_messages enable row level security;
alter table public.support_submission_attempts enable row level security;
alter table public.support_faq_entries enable row level security;
alter table public.support_email_templates enable row level security;
alter table public.support_email_settings enable row level security;

-- Support APIs use the server-only service role after enforcing auth/validation.
-- The application-facing roles receive no direct customer enquiry, message, rate-limit,
-- or template settings access.
drop policy if exists "Active admins manage support enquiries" on public.support_enquiries;
create policy "Active admins manage support enquiries" on public.support_enquiries
  for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
drop policy if exists "Active admins manage support messages" on public.support_enquiry_messages;
create policy "Active admins manage support messages" on public.support_enquiry_messages
  for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
drop policy if exists "No direct support attempt access" on public.support_submission_attempts;
create policy "No direct support attempt access" on public.support_submission_attempts
  for all using (false) with check (false);
drop policy if exists "Public can read active support FAQs" on public.support_faq_entries;
create policy "Public can read active support FAQs" on public.support_faq_entries
  for select to anon, authenticated using (is_active);
drop policy if exists "Active admins manage support FAQs" on public.support_faq_entries;
create policy "Active admins manage support FAQs" on public.support_faq_entries
  for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
drop policy if exists "Active admins manage support templates" on public.support_email_templates;
create policy "Active admins manage support templates" on public.support_email_templates
  for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
drop policy if exists "Active admins manage support email settings" on public.support_email_settings;
create policy "Active admins manage support email settings" on public.support_email_settings
  for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());

grant select on public.support_faq_entries to anon, authenticated;
grant insert, update, delete on public.support_faq_entries to authenticated;
grant all on public.support_enquiries, public.support_enquiry_messages, public.support_submission_attempts, public.support_faq_entries, public.support_email_templates, public.support_email_settings to service_role;
grant usage, select on sequence public.support_submission_attempts_id_seq to service_role;

-- Serialize per-address rate-limit checks so simultaneous requests cannot bypass the limit.
create or replace function public.register_support_submission(p_source_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent_attempts integer;
begin
  if p_source_ip_hash is null or p_source_ip_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid support submission key.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_source_ip_hash, 0));
  delete from public.support_submission_attempts
  where created_at < pg_catalog.now() - interval '30 days';

  select count(*)::integer into recent_attempts
  from public.support_submission_attempts
  where source_ip_hash = p_source_ip_hash
    and created_at >= pg_catalog.now() - interval '15 minutes';

  if recent_attempts >= 5 then
    return false;
  end if;

  insert into public.support_submission_attempts (source_ip_hash) values (p_source_ip_hash);
  return true;
end;
$$;
revoke all on function public.register_support_submission(text) from public, anon, authenticated;
grant execute on function public.register_support_submission(text) to service_role;

insert into public.support_email_templates
  (category, admin_subject, admin_body, customer_subject, customer_body, expected_response)
values
  ('general', 'General enquiry {{reference}} — {{subject}}', 'A customer has sent a general enquiry. Review the details below and respond from the support queue.', 'We received your message — {{reference}}', 'Thank you for contacting Step Into Style. Your general enquiry has been received and is in our support queue.', 'Our team will respond as soon as possible.'),
  ('order', 'Order support {{reference}} — {{subject}}', 'A customer needs help with an order. Check the order reference and current order details before responding.', 'Your order enquiry is with our team — {{reference}}', 'We have received your order support request. Our team will review the details you shared and follow up.', 'Our team will respond as soon as possible.'),
  ('payment_mpesa', 'M-Pesa/payment issue {{reference}} — {{subject}}', 'A customer reported a payment or M-Pesa issue. Review the order reference and payment status securely before responding.', 'We received your payment support request — {{reference}}', 'Your payment support request has been received. Please do not share your M-Pesa PIN or one-time password with anyone.', 'Our team will respond as soon as possible.'),
  ('shipping', 'Shipping enquiry {{reference}} — {{subject}}', 'A customer has a shipping or delivery enquiry. Review configured delivery details and the associated order before responding.', 'We received your delivery enquiry — {{reference}}', 'Your shipping and delivery enquiry has been received. Our team will review the delivery information you provided.', 'Our team will respond as soon as possible.'),
  ('returns_refunds', 'Returns/refunds request {{reference}} — {{subject}}', 'A customer has requested help with a return or refund. Review the store policy and order details before confirming next steps.', 'We received your returns/refunds request — {{reference}}', 'Your returns or refunds request has been received. Our team will review it against the applicable store policy and contact you.', 'Our team will respond as soon as possible.'),
  ('product', 'Product enquiry {{reference}} — {{subject}}', 'A customer has a product question. Check current product details and availability before responding.', 'We received your product enquiry — {{reference}}', 'Your product enquiry has been received. Our team will review the item details and help with your question.', 'Our team will respond as soon as possible.'),
  ('account', 'Account assistance {{reference}} — {{subject}}', 'A customer needs account assistance. Do not request passwords, verification codes, or payment credentials.', 'We received your account assistance request — {{reference}}', 'Your account assistance request has been received. For your security, never send us your password or one-time verification codes.', 'Our team will respond as soon as possible.'),
  ('complaint', 'Customer complaint {{reference}} — {{subject}}', 'A customer has submitted a complaint. Review the complete history and handle the matter with care.', 'We received your feedback — {{reference}}', 'Thank you for bringing this to our attention. Your message has been received and will be reviewed by our support team.', 'Our team will respond as soon as possible.'),
  ('technical', 'Technical support {{reference}} — {{subject}}', 'A customer reported a technical issue. Review the reported steps and investigate without requesting sensitive credentials.', 'We received your technical support request — {{reference}}', 'Your technical support request has been received. Our team will review the issue details you provided.', 'Our team will respond as soon as possible.'),
  ('other', 'Customer support enquiry {{reference}} — {{subject}}', 'A customer has submitted a support enquiry. Review the details below and direct it to the appropriate team.', 'We received your support enquiry — {{reference}}', 'Your support enquiry has been received and will be directed to the appropriate team.', 'Our team will respond as soon as possible.')
on conflict (category) do nothing;

insert into public.support_faq_entries (category, question, answer, sort_order) values
  ('orders', 'How do I place an order?', 'Browse the products, add your selections to the bag, then continue to checkout and follow the on-screen instructions.', 10),
  ('orders', 'How do I know if my order was received?', 'After checkout, check the order confirmation on screen or in your account order history. If you are unsure, contact support with your payment or checkout details.', 20),
  ('orders', 'Can I modify my order after placing it?', 'Please contact support as soon as possible with your order number. Changes may depend on the order status; our team will confirm what is possible.', 30),
  ('orders', 'How do I cancel an order?', 'Contact support with your order number as soon as possible. The available options depend on the current order status and applicable store policy.', 40),
  ('orders', 'Where can I find my order number?', 'Your order number is shown in the order confirmation and in your account order details.', 50),
  ('payments', 'How do I pay using M-Pesa?', 'Choose the M-Pesa payment option at checkout and follow the payment prompt. Never share your M-Pesa PIN or one-time password with support.', 10),
  ('payments', 'What happens if an M-Pesa payment fails?', 'Check the payment status in your order details and follow any retry instructions shown at checkout. Contact support if the issue continues.', 20),
  ('payments', 'What if money is deducted but my order is not confirmed?', 'Do not make another payment until you have checked the order status. Contact support with your order number and M-Pesa transaction code; never share your PIN.', 30),
  ('payments', 'Can I use a different phone number to pay?', 'Follow the phone number instructions shown in checkout. If the payment prompt is sent to the wrong number, contact support before retrying.', 40),
  ('payments', 'How do I confirm my payment?', 'Check the payment status in your account order details. If it remains unclear, contact support with your order number and transaction code.', 50),
  ('shipping', 'How long does delivery take?', 'The storefront currently indicates delivery in 1–3 working days. Check the Shipping & Delivery section for the latest configured details or contact support about your order.', 10),
  ('shipping', 'Do you deliver outside Nairobi?', 'The storefront indicates delivery across Kenya. Contact support with your location to confirm availability for your order.', 20),
  ('shipping', 'How much does delivery cost?', 'Any delivery charge applicable to your order is shown during checkout. Contact support if you need help understanding a charge.', 30),
  ('shipping', 'How do I track my order?', 'Sign in and open your order details to view available status updates. Contact support with your order number if you need further help.', 40),
  ('shipping', 'What happens if my delivery is delayed?', 'Contact support with your order number and delivery location so the team can check the latest order information.', 50),
  ('returns', 'Can I return a product?', 'Return eligibility and timing follow the store’s published return policy. Review the policy or contact support before sending an item back.', 10),
  ('returns', 'What happens if I receive a damaged item?', 'Contact support with your order number and a description of the issue. The team will advise you on next steps under the applicable policy.', 20),
  ('returns', 'How do I request a refund?', 'Contact support with your order number and reason for the request. Refund eligibility and processing depend on the applicable policy and payment method.', 30),
  ('returns', 'What if I receive the wrong product?', 'Contact support with your order number and details of the item received. The team will review the order and advise you.', 40),
  ('returns', 'How long does a refund take?', 'Processing time depends on the payment method and the applicable refund process. Contact support with your order number for an update.', 50),
  ('products', 'How do I check product availability?', 'Current availability is shown on the product page. Contact support if you need help with a specific product or size.', 10),
  ('products', 'How do I select the correct shoe size?', 'Review the available size options on the product page. Contact support with the product name and your sizing question for assistance.', 20),
  ('products', 'Will a product be restocked?', 'Restock plans can vary. Contact support with the product name or link and the team can check for updates.', 30),
  ('products', 'How do I get assistance choosing a product?', 'Send the product name or link and describe what you are looking for through the contact form or WhatsApp support.', 40),
  ('accounts', 'How do I create an account?', 'Customer accounts are currently activated through an invitation process. Contact support if you need help accessing your account.', 10),
  ('accounts', 'How do I reset my password?', 'Use the Forgot password link on the login page and follow the instructions sent to your account email.', 20),
  ('accounts', 'Why is my account awaiting approval?', 'Some accounts require administrator review before activation. Contact support using the email address associated with your account for assistance.', 30),
  ('accounts', 'How do I update my personal information?', 'Sign in and visit your profile to update the information available there. Contact support if you need help.', 40),
  ('general', 'How do I contact customer support?', 'Use the contact form on this page, email the configured support address, or start a WhatsApp conversation using the support button.', 10),
  ('general', 'How long does it take to receive a response?', 'The expected response guidance is shown when you submit a support request. Urgent order or payment concerns should include the order number where available.', 20),
  ('general', 'How do I report a problem?', 'Choose the closest enquiry category, describe what happened, and include an order number when relevant. Do not include passwords, PINs, or one-time codes.', 30)
on conflict (category, question) do nothing;
