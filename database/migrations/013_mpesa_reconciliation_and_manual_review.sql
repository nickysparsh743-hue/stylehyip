-- Durable M-Pesa attempt reconciliation and administrator-verified manual references.
-- This migration changes schema and functions only; it does not rewrite production rows.

alter table public.payments
  add column if not exists manual_reference text,
  add column if not exists manual_reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists manual_reviewed_at timestamptz,
  add column if not exists manual_review_note text,
  add column if not exists manual_rejection_reason text,
  add column if not exists last_status_query_at timestamptz,
  add column if not exists settlement_verified_at timestamptz;

alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('unpaid','initiating','pending','no_response','timeout','awaiting_manual_verification','paid','successful','failed','cancelled','refunded'));

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending_payment','pending','confirmed','processing','paid','shipped','delivered','cancelled','refunded'));

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid','pending','awaiting_manual_verification','paid','failed','partially_paid','refunded'));

-- These indexes intentionally fail rather than silently choose among conflicting attempts/receipts.
-- Check legacy data first if an index reports duplicates; do not delete history to force migration success.
create unique index if not exists uq_payments_checkout_request_id
  on public.payments(checkout_request_id) where checkout_request_id is not null;
create unique index if not exists uq_payments_merchant_request_id
  on public.payments(merchant_request_id) where merchant_request_id is not null;
create unique index if not exists uq_payments_manual_reference
  on public.payments(upper(btrim(manual_reference))) where manual_reference is not null;
create unique index if not exists uq_payments_successful_receipt
  on public.payments(upper(btrim(mpesa_receipt_number)))
  where mpesa_receipt_number is not null and status in ('paid','successful');
create unique index if not exists uq_payments_one_active_stk_per_order
  on public.payments(order_id) where status in ('initiating','pending','no_response');

create index if not exists idx_payments_manual_review
  on public.payments(created_at desc) where status = 'awaiting_manual_verification';

alter table public.payments enable row level security;

create or replace function public.begin_mpesa_payment_attempt(p_order_id uuid, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders%rowtype;
  payment_row public.payments%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Payment initiation is server-only.' using errcode = '42501';
  end if;

  select * into order_row from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if order_row.payment_status = 'paid' then raise exception 'This order has already been paid.'; end if;
  if order_row.payment_status = 'awaiting_manual_verification' then
    raise exception 'A manual M-Pesa reference is awaiting administrator verification.';
  end if;
  if order_row.status in ('cancelled','refunded','delivered')
    or (order_row.expires_at is not null and order_row.expires_at <= now()) then
    raise exception 'This order has expired or been cancelled.';
  end if;
  if coalesce(order_row.total, 0) <= 0 or coalesce(trim(p_phone), '') = '' then
    raise exception 'A valid payment amount and phone number are required.';
  end if;

  select * into payment_row
  from public.payments
  where order_id = p_order_id and status in ('initiating','pending','no_response')
  order by created_at desc
  limit 1
  for update;

  if found then
    return jsonb_build_object(
      'created', false,
      'paymentId', payment_row.id,
      'status', payment_row.status,
      'checkoutRequestId', payment_row.checkout_request_id,
      'merchantRequestId', payment_row.merchant_request_id
    );
  end if;

  if not exists (
    select 1 from public.inventory_reservations
    where order_id = p_order_id and status = 'active' and expires_at > now()
  ) then
    perform public.reserve_order_stock(p_order_id);
  end if;

  insert into public.payments(order_id, provider, payment_method, status, reference, amount, payer_phone, phone_number)
  values (p_order_id, 'mpesa', 'mpesa', 'initiating', 'MPESA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), order_row.total, p_phone, p_phone)
  returning * into payment_row;

  update public.orders
  set payment_status = 'pending', updated_at = now()
  where id = p_order_id;

  return jsonb_build_object(
    'created', true,
    'paymentId', payment_row.id,
    'status', payment_row.status,
    'checkoutRequestId', null,
    'merchantRequestId', null
  );
end;
$$;

create or replace function public.claim_mpesa_status_query(p_payment_id uuid, p_min_interval_seconds integer default 15)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare claimed_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Payment reconciliation is server-only.' using errcode = '42501';
  end if;

  update public.payments
  set last_status_query_at = now()
  where id = p_payment_id
    and status in ('pending','no_response','failed','cancelled','timeout')
    and checkout_request_id is not null
    and (last_status_query_at is null or last_status_query_at <= now() - make_interval(secs => greatest(p_min_interval_seconds, 1)))
  returning id into claimed_id;

  return claimed_id is not null;
end;
$$;

create or replace function public.record_mpesa_query_pending(p_payment_id uuid, p_result_description text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare updated_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Payment reconciliation is server-only.' using errcode = '42501'; end if;
  update public.payments set status = 'pending', result_code = null,
    result_description = left(coalesce(p_result_description,'Safaricom has not returned a final result yet.'),500), updated_at = now()
  where id = p_payment_id and status in ('pending','no_response','failed','cancelled','timeout')
  returning id into updated_id;
  return updated_id is not null;
end;
$$;

create or replace function public.record_mpesa_stk_response(
  p_payment_id uuid,
  p_checkout_request_id text,
  p_merchant_request_id text,
  p_description text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare updated_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Payment initiation is server-only.' using errcode = '42501'; end if;
  if coalesce(trim(p_checkout_request_id), '') = '' or coalesce(trim(p_merchant_request_id), '') = '' then
    raise exception 'Both Safaricom request IDs are required.';
  end if;
  update public.payments set status = 'pending', checkout_request_id = p_checkout_request_id,
    merchant_request_id = p_merchant_request_id, result_code = '0', result_description = p_description,
    updated_at = now()
  where id = p_payment_id and status = 'initiating'
  returning id into updated_id;
  return updated_id is not null;
end;
$$;

create or replace function public.finish_mpesa_initiation(
  p_payment_id uuid,
  p_definitive_failure boolean,
  p_result_description text
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare payment_row public.payments%rowtype; order_row public.orders%rowtype; payment_order_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Payment initiation is server-only.' using errcode = '42501'; end if;
  select order_id into payment_order_id from public.payments where id = p_payment_id;
  if not found then raise exception 'Payment attempt not found.'; end if;
  select * into order_row from public.orders where id = payment_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  select * into payment_row from public.payments where id = p_payment_id for update;
  if payment_row.status not in ('initiating','pending','no_response') then return payment_row.status; end if;
  if p_definitive_failure then
    update public.payments set status = 'failed', result_code = 'STK_REJECTED', result_description = left(coalesce(p_result_description,'Safaricom rejected the request.'),500), updated_at = now()
      where id = p_payment_id;
    if order_row.payment_status <> 'paid' and order_row.payment_status <> 'refunded' then
      update public.orders set payment_status = 'failed', updated_at = now() where id = order_row.id;
      perform public.release_order_stock(order_row.id,'Safaricom definitively rejected the STK Push request.');
    end if;
    return 'failed';
  end if;
  update public.payments set status = 'no_response', result_code = 'NO_RESPONSE', result_description = left(coalesce(p_result_description,'No definitive response was received from Safaricom.'),500), updated_at = now()
    where id = p_payment_id;
  update public.orders set payment_status = 'pending', updated_at = now()
    where id = order_row.id and payment_status not in ('paid','refunded');
  return 'no_response';
end;
$$;

create or replace function public.complete_mpesa_payment_attempt(
  p_payment_id uuid,
  p_checkout_request_id text,
  p_merchant_request_id text,
  p_result_code text,
  p_result_description text,
  p_amount integer default null,
  p_receipt text default null,
  p_phone text default null,
  p_transaction_date text default null,
  p_source text default 'callback'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.payments%rowtype;
  order_row public.orders%rowtype;
  result_number integer;
  finalized_count integer;
  has_other_attempt boolean;
  payment_order_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Payment settlement is server-only.' using errcode = '42501';
  end if;
  if p_source not in ('callback','query') then raise exception 'Invalid settlement source.'; end if;
  if p_result_code is null or p_result_code !~ '^[0-9]+$' then raise exception 'A valid Safaricom result code is required.'; end if;
  result_number := p_result_code::integer;

  select order_id into payment_order_id from public.payments where id = p_payment_id;
  if not found then raise exception 'Payment attempt not found.'; end if;
  select * into order_row from public.orders where id = payment_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  select * into payment_row from public.payments where id = p_payment_id for update;

  if p_checkout_request_id is null or payment_row.checkout_request_id is distinct from p_checkout_request_id then
    raise exception 'Safaricom checkout request does not match the stored payment attempt.';
  end if;
  if p_merchant_request_id is not null and payment_row.merchant_request_id is distinct from p_merchant_request_id then
    raise exception 'Safaricom merchant request does not match the stored payment attempt.';
  end if;
  if p_amount is not null and p_amount <> payment_row.amount then
    raise exception 'Safaricom amount does not match the payment attempt.';
  end if;
  if p_source = 'callback' and result_number = 0 and (p_amount is null or coalesce(trim(p_receipt), '') = '') then
    raise exception 'Successful callback is missing the amount or M-Pesa receipt.';
  end if;

  if payment_row.status in ('successful','paid') then
    return jsonb_build_object('status','successful','duplicate',true,'orderId',order_row.id);
  end if;

  if result_number = 0 then
    if exists (
      select 1 from public.payments other
      where other.id <> payment_row.id
        and upper(btrim(other.mpesa_receipt_number)) = upper(btrim(p_receipt))
        and other.status in ('paid','successful')
    ) then
      raise exception 'This M-Pesa receipt has already been applied to another payment.';
    end if;

    if order_row.payment_status = 'paid' then
      update public.payments set
        status = 'successful', result_code = p_result_code, result_description = coalesce(p_result_description, 'Successful M-Pesa payment.'),
        mpesa_receipt_number = coalesce(nullif(trim(p_receipt), ''), mpesa_receipt_number),
        phone_number = coalesce(nullif(trim(p_phone), ''), phone_number), payer_phone = coalesce(nullif(trim(p_phone), ''), payer_phone),
        transaction_date = coalesce(nullif(trim(p_transaction_date), ''), transaction_date), settlement_verified_at = now(), updated_at = now()
      where id = payment_row.id;
      perform public.log_order_activity(order_row.id, 'possible_duplicate_payment', 'An additional successful M-Pesa payment needs administrator reconciliation.', 'system', null, p_receipt, false, jsonb_build_object('paymentId', payment_row.id, 'amount', payment_row.amount));
      return jsonb_build_object('status','successful','duplicateOrderPayment',true,'orderId',order_row.id);
    end if;

    if order_row.status in ('cancelled','refunded') or order_row.payment_status = 'refunded' then
      update public.payments set
        status = 'successful', result_code = p_result_code,
        result_description = coalesce(p_result_description, 'Successful M-Pesa payment received after order cancellation; refund review required.'),
        amount = coalesce(p_amount, amount), mpesa_receipt_number = coalesce(nullif(trim(p_receipt), ''), mpesa_receipt_number),
        phone_number = coalesce(nullif(trim(p_phone), ''), phone_number), payer_phone = coalesce(nullif(trim(p_phone), ''), payer_phone),
        transaction_date = coalesce(nullif(trim(p_transaction_date), ''), transaction_date), settlement_verified_at = now(), updated_at = now()
      where id = payment_row.id;
      update public.orders set payment_status = 'paid', paid_at = coalesce(paid_at, now()),
        amount_paid = greatest(coalesce(amount_paid,0), payment_row.amount),
        internal_admin_note = concat_ws(E'\n', nullif(internal_admin_note,''), 'Verified payment arrived after order cancellation; refund or resolution required.'), updated_at = now()
      where id = order_row.id;
      perform public.log_order_activity(order_row.id,'late_payment_after_cancellation','A verified M-Pesa payment arrived after this order was cancelled; administrator resolution is required.','system',null,p_receipt,true,jsonb_build_object('paymentId',payment_row.id,'amount',payment_row.amount));
      return jsonb_build_object('status','successful','latePayment',true,'orderId',order_row.id,'orderStatus',order_row.status);
    end if;

    finalized_count := (select count(*) from public.inventory_reservations where order_id = order_row.id and status = 'finalized');
    if finalized_count = 0 then
      begin
        if not exists (
          select 1 from public.inventory_reservations
          where order_id = order_row.id and status = 'active' and expires_at > now()
        ) then
          perform public.reserve_order_stock(order_row.id);
        end if;
        finalized_count := public.finalize_order_stock(order_row.id);
      exception when others then
        finalized_count := 0;
      end;
    end if;

    update public.payments set
      status = 'successful', result_code = p_result_code, result_description = coalesce(p_result_description, 'Successful M-Pesa payment.'),
      amount = coalesce(p_amount, amount), mpesa_receipt_number = coalesce(nullif(trim(p_receipt), ''), mpesa_receipt_number),
      phone_number = coalesce(nullif(trim(p_phone), ''), phone_number), payer_phone = coalesce(nullif(trim(p_phone), ''), payer_phone),
      transaction_date = coalesce(nullif(trim(p_transaction_date), ''), transaction_date), settlement_verified_at = now(), updated_at = now()
    where id = payment_row.id;

    update public.orders set payment_status = 'paid', status = 'confirmed', paid_at = coalesce(paid_at, now()),
      amount_paid = greatest(coalesce(amount_paid, 0), payment_row.amount),
      internal_admin_note = case when finalized_count <= 0 then concat_ws(E'\n', nullif(internal_admin_note,''), 'Verified payment received; inventory allocation requires administrator review.') else internal_admin_note end,
      updated_at = now()
    where id = order_row.id;

    update public.payments set status = 'cancelled', result_code = 'SUPERSEDED', result_description = 'Order was paid by another verified attempt.', updated_at = now()
    where order_id = order_row.id and id <> payment_row.id and status in ('initiating','pending','no_response','awaiting_manual_verification');

    perform public.log_order_activity(order_row.id, 'mpesa_payment_confirmed', 'M-Pesa payment was verified by Safaricom.', 'system', null, p_receipt, true, jsonb_build_object('paymentId', payment_row.id, 'amount', coalesce(p_amount, payment_row.amount)));
    if finalized_count <= 0 then
      perform public.log_order_activity(order_row.id, 'payment_stock_allocation_review', 'Verified payment received, but stock allocation requires administrator review.', 'system', null, p_receipt, false, jsonb_build_object('paymentId', payment_row.id));
    end if;
    return jsonb_build_object('status','successful','duplicate',false,'orderId',order_row.id);
  end if;

  if result_number = 1037 then
    update public.payments set status = 'timeout', result_code = p_result_code,
      result_description = coalesce(p_result_description, 'Safaricom confirmed that the STK request timed out.'), updated_at = now()
    where id = payment_row.id;
    update public.orders set payment_status = case when exists (
      select 1 from public.payments other where other.order_id = order_row.id and other.id <> payment_row.id and other.status in ('initiating','pending','no_response')
    ) then 'pending' else 'unpaid' end, updated_at = now()
    where id = order_row.id and payment_status not in ('paid','refunded');
    perform public.release_order_stock(order_row.id,'Safaricom confirmed the STK request timed out.');
    return jsonb_build_object('status','timeout','duplicate',false,'orderId',order_row.id);
  end if;

  update public.payments set status = case when result_number = 1032 then 'cancelled' else 'failed' end,
    result_code = p_result_code, result_description = coalesce(p_result_description, 'Safaricom did not complete this payment.'),
    phone_number = coalesce(nullif(trim(p_phone), ''), phone_number), payer_phone = coalesce(nullif(trim(p_phone), ''), payer_phone),
    transaction_date = coalesce(nullif(trim(p_transaction_date), ''), transaction_date), updated_at = now()
  where id = payment_row.id;

  select exists (
    select 1 from public.payments other
    where other.order_id = order_row.id and other.id <> payment_row.id
      and other.status in ('initiating','pending','no_response','awaiting_manual_verification')
  ) into has_other_attempt;

  if order_row.payment_status <> 'paid' and order_row.payment_status <> 'refunded' and not has_other_attempt then
    update public.orders set payment_status = case when result_number = 1032 then 'unpaid' else 'failed' end, updated_at = now()
    where id = order_row.id;
    perform public.release_order_stock(order_row.id, 'M-Pesa payment was not completed.');
  end if;

  return jsonb_build_object('status', case when result_number = 1032 then 'cancelled' else 'failed' end, 'duplicate',false,'orderId',order_row.id);
end;
$$;

create or replace function public.submit_manual_mpesa_reference(
  p_order_id uuid,
  p_reference text,
  p_amount integer,
  p_phone text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders%rowtype;
  payment_row public.payments%rowtype;
  normalized_reference text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Manual payment submission is server-only.' using errcode = '42501';
  end if;
  normalized_reference := upper(btrim(coalesce(p_reference, '')));
  if normalized_reference !~ '^[A-Z0-9]{8,12}$' then raise exception 'Enter a valid 8–12 character M-Pesa receipt code.'; end if;
  if p_amount is null or p_amount <= 0 or coalesce(trim(p_phone), '') = '' then raise exception 'A valid amount and payer phone are required.'; end if;

  select * into order_row from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if order_row.payment_status = 'paid' or order_row.status in ('cancelled','refunded','delivered')
    or (order_row.expires_at is not null and order_row.expires_at <= now()) then
    raise exception 'This order is no longer eligible for payment.';
  end if;
  if p_amount <> order_row.total then raise exception 'Submitted amount must match the order total.'; end if;
  if exists (select 1 from public.payments where upper(btrim(manual_reference)) = normalized_reference) then
    select * into payment_row from public.payments where order_id = p_order_id and upper(btrim(manual_reference)) = normalized_reference limit 1;
    if found and payment_row.status = 'awaiting_manual_verification' then
      return jsonb_build_object('paymentId',payment_row.id,'status',payment_row.status,'duplicate',true);
    end if;
    raise exception 'This M-Pesa receipt has already been submitted.';
  end if;
  if exists (select 1 from public.payments where upper(btrim(mpesa_receipt_number)) = normalized_reference and status in ('paid','successful')) then
    raise exception 'This M-Pesa receipt has already been used.';
  end if;
  if exists (select 1 from public.payments where order_id = p_order_id and status = 'awaiting_manual_verification') then
    raise exception 'A manual M-Pesa reference is already awaiting review.';
  end if;
  if exists (
    select 1 from public.payments
    where order_id = p_order_id and status in ('initiating','pending','no_response')
      and not (status = 'no_response' and checkout_request_id is null)
  ) then
    raise exception 'An STK request is not resolved yet. Check its status before submitting a manual reference.';
  end if;

  update public.payments set status = 'cancelled', result_code = 'MANUAL_RECONCILIATION',
    result_description = 'No Safaricom checkout ID was returned; customer submitted a receipt for administrator reconciliation.', updated_at = now()
  where order_id = p_order_id and status = 'no_response' and checkout_request_id is null;

  insert into public.payments(order_id,provider,payment_method,status,reference,manual_reference,amount,payer_phone,phone_number,result_description)
  values(p_order_id,'mpesa','mpesa','awaiting_manual_verification','MANUAL-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),normalized_reference,p_amount,p_phone,p_phone,'Customer submitted a reference; administrator verification is required.')
  returning * into payment_row;

  update public.orders set payment_status = 'awaiting_manual_verification', updated_at = now() where id = p_order_id;
  perform public.log_order_activity(p_order_id,'manual_payment_submitted','M-Pesa reference submitted and awaiting administrator verification.','customer',order_row.user_id,normalized_reference,true,jsonb_build_object('paymentId',payment_row.id,'amount',p_amount));
  return jsonb_build_object('paymentId',payment_row.id,'status',payment_row.status,'duplicate',false);
end;
$$;

create or replace function public.review_manual_mpesa_payment(
  p_payment_id uuid,
  p_admin_id uuid,
  p_approve boolean,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.payments%rowtype;
  order_row public.orders%rowtype;
  finalized_count integer;
  payment_order_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Manual payment review is server-only.' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A verification note or rejection reason is required.'; end if;

  select order_id into payment_order_id from public.payments where id = p_payment_id;
  if not found then raise exception 'Payment submission not found.'; end if;
  select * into order_row from public.orders where id = payment_order_id for update;
  select * into payment_row from public.payments where id = p_payment_id for update;
  if not exists (
    select 1 from public.profiles p where p.id = p_admin_id and lower(trim(p.role)) = 'admin'
      and p.account_status = 'active' and p.is_active is distinct from false and p.deleted_at is null
  ) then raise exception 'Active administrator verification is required.' using errcode = '42501'; end if;

  if payment_row.status in ('successful','paid') then
    return jsonb_build_object('status','successful','duplicate',true,'orderId',order_row.id);
  end if;
  if payment_row.status <> 'awaiting_manual_verification' or coalesce(payment_row.manual_reference,'') = '' then
    raise exception 'This payment is not awaiting manual verification.';
  end if;
  if order_row.payment_status = 'paid' or order_row.payment_status = 'refunded' then
    raise exception 'This order already has a final payment status.';
  end if;

  if p_approve then
    if payment_row.amount <> order_row.total then raise exception 'Submitted amount no longer matches the order total.'; end if;
    if exists (
      select 1 from public.payments other where other.order_id = order_row.id and other.id <> payment_row.id and other.status in ('paid','successful')
    ) then raise exception 'Another payment has already settled this order.'; end if;
    if exists (
      select 1 from public.payments other where other.id <> payment_row.id
        and upper(btrim(other.mpesa_receipt_number)) = upper(btrim(payment_row.manual_reference))
        and other.status in ('paid','successful')
    ) then raise exception 'This receipt has already been confirmed for another payment.'; end if;

    if order_row.status in ('cancelled','refunded') then
      update public.payments set status = 'successful', mpesa_receipt_number = manual_reference,
        result_code = 'MANUAL_VERIFIED', result_description = 'Manually verified against merchant M-Pesa records; late payment resolution required.',
        manual_reviewed_by = p_admin_id, manual_reviewed_at = now(), manual_review_note = trim(p_reason), settlement_verified_at = now(), updated_at = now()
      where id = payment_row.id;
      update public.orders set payment_status = 'paid', paid_at = coalesce(paid_at,now()),
        amount_paid = greatest(coalesce(amount_paid,0),payment_row.amount),
        internal_admin_note = concat_ws(E'\n',nullif(internal_admin_note,''),'Verified payment arrived after order cancellation; refund or resolution required.'), updated_at = now()
      where id = order_row.id;
      perform public.log_order_activity(order_row.id,'late_manual_payment_approved','A manually verified M-Pesa payment arrived after this order was cancelled; administrator resolution is required.','administrator',p_admin_id,payment_row.manual_reference,true,jsonb_build_object('paymentId',payment_row.id,'amount',payment_row.amount));
      return jsonb_build_object('status','successful','latePayment',true,'duplicate',false,'orderId',order_row.id,'orderStatus',order_row.status);
    end if;

    finalized_count := (select count(*) from public.inventory_reservations where order_id = order_row.id and status = 'finalized');
    if finalized_count = 0 then
      begin
        if not exists (select 1 from public.inventory_reservations where order_id = order_row.id and status = 'active' and expires_at > now()) then
          perform public.reserve_order_stock(order_row.id);
        end if;
        finalized_count := public.finalize_order_stock(order_row.id);
      exception when others then
        finalized_count := 0;
      end;
    end if;

    update public.payments set status = 'successful', mpesa_receipt_number = manual_reference,
      result_code = 'MANUAL_VERIFIED', result_description = 'Manually verified against merchant M-Pesa records.',
      manual_reviewed_by = p_admin_id, manual_reviewed_at = now(), manual_review_note = trim(p_reason), updated_at = now(), settlement_verified_at = now()
    where id = payment_row.id;
    update public.orders set payment_status = 'paid', status = 'confirmed', paid_at = coalesce(paid_at,now()),
      amount_paid = greatest(coalesce(amount_paid,0), payment_row.amount),
      internal_admin_note = case when finalized_count <= 0 then concat_ws(E'\n', nullif(internal_admin_note,''), 'Verified M-Pesa reference; inventory allocation requires administrator review.') else internal_admin_note end,
      updated_at = now()
    where id = order_row.id;
    update public.payments set status = 'cancelled', result_code = 'SUPERSEDED', result_description = 'Order was paid by an administrator-verified reference.', updated_at = now()
    where order_id = order_row.id and id <> payment_row.id and status in ('initiating','pending','no_response','awaiting_manual_verification');
    perform public.log_order_activity(order_row.id,'manual_payment_approved','M-Pesa reference was verified by an administrator.','administrator',p_admin_id,payment_row.manual_reference,true,jsonb_build_object('paymentId',payment_row.id,'amount',payment_row.amount));
    if finalized_count <= 0 then
      perform public.log_order_activity(order_row.id,'payment_stock_allocation_review','Verified payment received, but stock allocation requires administrator review.','system',null,payment_row.manual_reference,false,jsonb_build_object('paymentId',payment_row.id));
    end if;
    return jsonb_build_object('status','successful','duplicate',false,'orderId',order_row.id);
  end if;

  update public.payments set status = 'failed', result_code = 'MANUAL_REJECTED', result_description = 'The submitted M-Pesa reference could not be verified.',
    manual_reviewed_by = p_admin_id, manual_reviewed_at = now(), manual_review_note = trim(p_reason), manual_rejection_reason = trim(p_reason), updated_at = now()
  where id = payment_row.id;
  update public.orders set payment_status = 'failed', updated_at = now() where id = order_row.id and payment_status = 'awaiting_manual_verification';
  perform public.release_order_stock(order_row.id,'Manual M-Pesa reference was rejected.');
  perform public.log_order_activity(order_row.id,'manual_payment_rejected','The submitted M-Pesa reference could not be verified. Please retry or contact support.','administrator',p_admin_id,payment_row.manual_reference,true,'{}'::jsonb);
  return jsonb_build_object('status','failed','duplicate',false,'orderId',order_row.id);
end;
$$;

-- Keep the existing administrator-recorded cash/bank/manual flow, but never let
-- it bypass a customer receipt review or race an unresolved STK attempt.
create or replace function public.confirm_manual_payment(
  p_order_id uuid,
  p_amount integer,
  p_method text,
  p_reference text,
  p_note text,
  p_admin_id uuid
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  ord public.orders%rowtype;
  finalized_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Payment confirmation is server-only.' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.profiles p where p.id = p_admin_id and lower(trim(p.role)) = 'admin'
      and p.account_status = 'active' and p.is_active is distinct from false and p.deleted_at is null
  ) then raise exception 'Active administrator verification is required.' using errcode = '42501'; end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if ord.status in ('cancelled','refunded','delivered') then raise exception 'Closed orders cannot receive a new payment confirmation.'; end if;
  if ord.payment_status in ('paid','refunded') then raise exception 'Payment has already been confirmed.'; end if;
  if exists (select 1 from public.payments where order_id = p_order_id and status = 'awaiting_manual_verification') then
    raise exception 'Review the customer-submitted M-Pesa reference in the manual payment queue.';
  end if;
  if exists (select 1 from public.payments where order_id = p_order_id and status in ('initiating','pending','no_response')) then
    raise exception 'Reconcile the pending STK request before recording another payment.';
  end if;
  if p_amount <> ord.total then raise exception 'Amount received must match the outstanding order total.'; end if;
  if coalesce(trim(p_method),'') = '' then raise exception 'Payment method is required.'; end if;
  if lower(trim(p_method)) = 'mpesa' then raise exception 'Use the administrator M-Pesa review queue for receipt verification.'; end if;

  if not exists (select 1 from public.inventory_reservations where order_id=p_order_id and status='active' and expires_at>now())
    and not exists (select 1 from public.inventory_reservations where order_id=p_order_id and status='finalized') then
    perform public.reserve_order_stock(p_order_id);
  end if;
  finalized_count := (select count(*) from public.inventory_reservations where order_id=p_order_id and status='finalized');
  if finalized_count = 0 then
    begin
      finalized_count := public.finalize_order_stock(p_order_id);
    exception when others then
      finalized_count := 0;
    end;
  end if;

  insert into public.payments(order_id,provider,payment_method,status,reference,mpesa_receipt_number,amount,transaction_date,result_description,phone_number,payer_phone,settlement_verified_at)
  values(p_order_id,lower(p_method),lower(p_method),'successful',p_reference,case when lower(p_method)='mpesa' then upper(trim(p_reference)) else null end,p_amount,to_char(now(),'YYYY-MM-DD HH24:MI:SS'),coalesce(p_note,'Administrator verified payment'),'','manual',now());

  update public.orders set payment_status='paid', status='confirmed', paid_at=coalesce(paid_at,now()), amount_paid=greatest(coalesce(amount_paid,0),p_amount),
    internal_admin_note=case when finalized_count <= 0 then concat_ws(E'\n',nullif(internal_admin_note,''),'Verified payment received; inventory allocation requires administrator review.') else coalesce(p_note,internal_admin_note) end,
    updated_at=now()
  where id=p_order_id;

  update public.payments set status='cancelled', result_code='SUPERSEDED', result_description='Order was paid by an administrator-recorded payment.', updated_at=now()
  where order_id=p_order_id and status in ('initiating','pending','no_response','awaiting_manual_verification');
  perform public.log_order_activity(p_order_id,'payment_manually_confirmed','Payment manually verified by administrator','administrator',p_admin_id,p_reference,true,jsonb_build_object('amount',p_amount,'method',p_method));
  if finalized_count <= 0 then
    perform public.log_order_activity(p_order_id,'payment_stock_allocation_review','Verified payment received, but stock allocation requires administrator review.','system',null,p_reference,false,'{}'::jsonb);
  end if;
  return true;
end;
$$;

-- Replace the order notification handler so confirmation is distinct from processing.
create or replace function public.handle_order_notification_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare admin record;
begin
  if tg_op = 'INSERT' then
    if new.user_id is not null then
      perform public.create_notification(new.user_id,'Order placed','Your order '||new.order_reference||' was placed successfully.','order_placed',new.id,'order','order_placed:'||new.id::text,30);
    end if;
    for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
      perform public.create_notification(admin.id,'New order received','A new order '||new.order_reference||' was placed.','order_placed',new.id,'order','admin_order_placed:'||new.id::text,30);
    end loop;
    return new;
  end if;

  if new.payment_status is distinct from old.payment_status then
    if new.user_id is not null then
      if new.payment_status='paid' then
        perform public.create_notification(new.user_id,'Payment confirmed','Payment for order '||new.order_reference||' was verified.','payment_success',new.id,'order','payment_success:'||new.id::text,30);
      elsif new.payment_status='failed' then
        perform public.create_notification(new.user_id,'Payment failed','Payment for order '||new.order_reference||' failed. You can retry payment.','payment_failed',new.id,'order','payment_failed:'||new.id::text,30);
      elsif new.payment_status='pending' then
        perform public.create_notification(new.user_id,'Payment initiated','A payment request was initiated for order '||new.order_reference||'.','payment_pending',new.id,'order','payment_initiated:'||new.id::text,30);
      elsif new.payment_status='awaiting_manual_verification' then
        perform public.create_notification(new.user_id,'Payment reference under review','Your M-Pesa reference for order '||new.order_reference||' is awaiting verification.','manual_payment_review',new.id,'order','manual_payment_review:'||new.id::text,30);
      end if;
    end if;
    if new.payment_status='paid' then
      for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
        perform public.create_notification(admin.id,'Payment received','A verified payment was received for order '||new.order_reference||'.','payment_success',new.id,'order','admin_payment_success:'||new.id::text,30);
      end loop;
    elsif new.payment_status='awaiting_manual_verification' then
      for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
        perform public.create_notification(admin.id,'M-Pesa reference needs review','A customer submitted an M-Pesa reference for order '||new.order_reference||'.','manual_payment_review',new.id,'order','admin_manual_payment_review:'||new.id::text,30);
      end loop;
    end if;
  end if;

  if new.status is distinct from old.status and new.user_id is not null then
    if new.status='confirmed' then
      perform public.create_notification(new.user_id,'Order confirmed','Payment is confirmed and order '||new.order_reference||' is confirmed.','order_confirmed',new.id,'order','order_confirmed:'||new.id::text,30);
    elsif new.status='processing' then
      perform public.create_notification(new.user_id,'Order processing','Order '||new.order_reference||' is now processing.','order_processing',new.id,'order','order_processing:'||new.id::text,30);
    elsif new.status='shipped' then
      perform public.create_notification(new.user_id,'Order shipped','Order '||new.order_reference||' has been shipped.','order_shipped',new.id,'order','order_shipped:'||new.id::text,30);
    elsif new.status='delivered' then
      perform public.create_notification(new.user_id,'Order delivered','Order '||new.order_reference||' was delivered.','order_delivered',new.id,'order','order_delivered:'||new.id::text,30);
    elsif new.status='cancelled' then
      perform public.create_notification(new.user_id,'Order cancelled','Order '||new.order_reference||' was cancelled.','order_cancelled',new.id,'order','order_cancelled:'||new.id::text,30);
    elsif new.status='refunded' then
      perform public.create_notification(new.user_id,'Refund update','A refund for order '||new.order_reference||' was initiated or completed.','refund_update',new.id,'order','refund:'||new.id::text,30);
    end if;
  end if;
  if new.status is distinct from old.status and new.status='confirmed' then
    for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
      perform public.create_notification(admin.id,'Order confirmed','Payment and order confirmation completed for '||new.order_reference||'.','order_confirmed',new.id,'order','admin_order_confirmed:'||new.id::text,30);
    end loop;
  end if;
  return new;
end;
$$;

revoke all on function public.begin_mpesa_payment_attempt(uuid,text) from public, anon, authenticated;
revoke all on function public.record_mpesa_stk_response(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.finish_mpesa_initiation(uuid,boolean,text) from public, anon, authenticated;
revoke all on function public.claim_mpesa_status_query(uuid,integer) from public, anon, authenticated;
revoke all on function public.record_mpesa_query_pending(uuid,text) from public, anon, authenticated;
revoke all on function public.complete_mpesa_payment_attempt(uuid,text,text,text,text,integer,text,text,text,text) from public, anon, authenticated;
revoke all on function public.submit_manual_mpesa_reference(uuid,text,integer,text) from public, anon, authenticated;
revoke all on function public.review_manual_mpesa_payment(uuid,uuid,boolean,text) from public, anon, authenticated;
revoke all on function public.confirm_manual_payment(uuid,integer,text,text,text,uuid) from public, anon, authenticated;
revoke all on function public.manual_inventory_adjust(uuid,text,integer,text,text,uuid) from public, anon, authenticated;
revoke all on function public.update_inventory_threshold(uuid,integer,text,uuid) from public, anon, authenticated;
revoke all on function public.reserve_order_stock(uuid) from public, anon, authenticated;
revoke all on function public.finalize_order_stock(uuid) from public, anon, authenticated;
revoke all on function public.release_order_stock(uuid,text) from public, anon, authenticated;
revoke all on function public.cancel_customer_order(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.log_order_activity(uuid,text,text,text,uuid,text,boolean,jsonb) from public, anon, authenticated;
revoke all on function public.expire_inventory_reservations() from public, anon, authenticated;
revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;
revoke all on function public.send_order_expiry_reminders() from public, anon, authenticated;
grant execute on function public.begin_mpesa_payment_attempt(uuid,text) to service_role;
grant execute on function public.record_mpesa_stk_response(uuid,text,text,text) to service_role;
grant execute on function public.finish_mpesa_initiation(uuid,boolean,text) to service_role;
grant execute on function public.claim_mpesa_status_query(uuid,integer) to service_role;
grant execute on function public.record_mpesa_query_pending(uuid,text) to service_role;
grant execute on function public.complete_mpesa_payment_attempt(uuid,text,text,text,text,integer,text,text,text,text) to service_role;
grant execute on function public.submit_manual_mpesa_reference(uuid,text,integer,text) to service_role;
grant execute on function public.review_manual_mpesa_payment(uuid,uuid,boolean,text) to service_role;
grant execute on function public.confirm_manual_payment(uuid,integer,text,text,text,uuid) to service_role;
grant execute on function public.manual_inventory_adjust(uuid,text,integer,text,text,uuid) to service_role;
grant execute on function public.update_inventory_threshold(uuid,integer,text,uuid) to service_role;
grant execute on function public.reserve_order_stock(uuid) to service_role;
grant execute on function public.finalize_order_stock(uuid) to service_role;
grant execute on function public.release_order_stock(uuid,text) to service_role;
grant execute on function public.cancel_customer_order(uuid,uuid,text) to service_role;
grant execute on function public.log_order_activity(uuid,text,text,text,uuid,text,boolean,jsonb) to service_role;
grant execute on function public.expire_inventory_reservations() to service_role;
grant execute on function public.expire_unpaid_orders() to service_role;
grant execute on function public.send_order_expiry_reminders() to service_role;
