-- Restrict customer payment rows to read-only access and harden verified settlement.
-- Receipt claims remain pending until an administrator checks merchant records.

DROP POLICY IF EXISTS "Users can manage their own payments" ON public.payments;
DROP POLICY IF EXISTS "Customers can read own payments" ON public.payments;
-- There are intentionally no authenticated payment-table policies. Customer and
-- administrator payment views are served by authorized API routes that return
-- field allowlists; the service role remains the only direct table accessor.

CREATE OR REPLACE FUNCTION public.enforce_verified_mpesa_settlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE expected_amount integer;
BEGIN
  IF lower(coalesce(new.provider, '')) = 'mpesa' AND new.status IN ('paid', 'successful') THEN
    SELECT total INTO expected_amount FROM public.orders WHERE id = new.order_id;
    IF expected_amount IS NULL OR new.amount IS DISTINCT FROM expected_amount THEN
      RAISE EXCEPTION 'Verified M-Pesa amount must match the order total.';
    END IF;
    IF coalesce(trim(new.mpesa_receipt_number), '') = '' THEN
      RAISE EXCEPTION 'A verified M-Pesa receipt is required before settlement.';
    END IF;
    IF new.settlement_verified_at IS NULL THEN
      RAISE EXCEPTION 'M-Pesa settlement must have a verification timestamp.';
    END IF;
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS payments_enforce_verified_mpesa_settlement ON public.payments;
CREATE TRIGGER payments_enforce_verified_mpesa_settlement
  BEFORE INSERT OR UPDATE OF status, amount, mpesa_receipt_number, settlement_verified_at, order_id, provider
  ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_mpesa_settlement();

CREATE OR REPLACE FUNCTION public.submit_manual_mpesa_reference(
  p_order_id uuid,
  p_reference text,
  p_amount integer,
  p_phone text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  order_row public.orders%rowtype;
  payment_row public.payments%rowtype;
  normalized_reference text;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Manual payment submission is server-only.' USING errcode = '42501';
  END IF;

  normalized_reference := upper(btrim(coalesce(p_reference, '')));
  IF normalized_reference !~ '^[A-Z0-9]{8,12}$' THEN RAISE EXCEPTION 'Invalid M-Pesa reference.'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR coalesce(trim(p_phone), '') = '' THEN
    RAISE EXCEPTION 'A valid amount and payer phone are required.';
  END IF;

  SELECT * INTO order_row FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;
  IF order_row.payment_status = 'paid' OR order_row.status IN ('cancelled', 'refunded', 'delivered')
    OR (order_row.expires_at IS NOT NULL AND order_row.expires_at <= now()) THEN
    RAISE EXCEPTION 'This order is no longer eligible for payment.';
  END IF;
  IF p_amount <> order_row.total THEN RAISE EXCEPTION 'Submitted amount does not match the order total.'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE upper(btrim(manual_reference)) = normalized_reference
  ) THEN
    SELECT * INTO payment_row FROM public.payments
    WHERE order_id = p_order_id AND upper(btrim(manual_reference)) = normalized_reference
    LIMIT 1;
    IF FOUND AND payment_row.status = 'awaiting_manual_verification' THEN
      RETURN jsonb_build_object('paymentId', payment_row.id, 'status', payment_row.status, 'duplicate', true);
    END IF;
    RAISE EXCEPTION 'This M-Pesa reference has already been associated with an order.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE upper(btrim(mpesa_receipt_number)) = normalized_reference
      AND status IN ('paid', 'successful')
  ) THEN
    RAISE EXCEPTION 'This M-Pesa reference has already been associated with an order.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE order_id = p_order_id AND status = 'awaiting_manual_verification'
  ) THEN
    RAISE EXCEPTION 'A manual M-Pesa reference is already awaiting review.';
  END IF;

  -- Do not cancel or erase an unresolved STK attempt. A later callback may still
  -- verify it, and begin_mpesa_payment_attempt continues to block duplicate pushes.
  INSERT INTO public.payments(
    order_id, provider, payment_method, status, reference, manual_reference,
    amount, payer_phone, phone_number, result_description
  ) VALUES (
    p_order_id, 'mpesa', 'mpesa', 'awaiting_manual_verification',
    'MANUAL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    normalized_reference, p_amount, p_phone, p_phone,
    'Customer submitted a receipt claim; administrator verification is required.'
  ) RETURNING * INTO payment_row;

  UPDATE public.orders SET payment_status = 'awaiting_manual_verification', updated_at = now()
  WHERE id = p_order_id;
  PERFORM public.log_order_activity(
    p_order_id, 'manual_payment_submitted',
    'M-Pesa reference submitted and awaiting administrator verification.',
    'customer', order_row.user_id, normalized_reference, true,
    jsonb_build_object('paymentId', payment_row.id, 'amount', p_amount)
  );
  RETURN jsonb_build_object('paymentId', payment_row.id, 'status', payment_row.status, 'duplicate', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.review_manual_mpesa_payment(
  p_payment_id uuid,
  p_admin_id uuid,
  p_approve boolean,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payment_row public.payments%rowtype;
  order_row public.orders%rowtype;
  finalized_count integer;
  payment_order_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Manual payment review is server-only.' USING errcode = '42501';
  END IF;
  IF (p_approve AND length(trim(coalesce(p_reason, ''))) < 20)
    OR (NOT p_approve AND length(trim(coalesce(p_reason, ''))) < 8) THEN
    RAISE EXCEPTION 'A detailed evidence note or rejection reason is required.';
  END IF;

  SELECT order_id INTO payment_order_id FROM public.payments WHERE id = p_payment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment submission not found.'; END IF;
  SELECT * INTO order_row FROM public.orders WHERE id = payment_order_id FOR UPDATE;
  SELECT * INTO payment_row FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_admin_id AND lower(trim(p.role)) = 'admin'
      AND p.account_status = 'active' AND p.is_active IS DISTINCT FROM false AND p.deleted_at IS NULL
  ) THEN RAISE EXCEPTION 'Active administrator verification is required.' USING errcode = '42501'; END IF;
  IF payment_row.status IN ('successful', 'paid') THEN
    RETURN jsonb_build_object('status', 'successful', 'duplicate', true, 'orderId', order_row.id);
  END IF;
  IF payment_row.status <> 'awaiting_manual_verification' OR coalesce(payment_row.manual_reference, '') = '' THEN
    RAISE EXCEPTION 'This payment is not awaiting manual verification.';
  END IF;
  IF order_row.payment_status = 'paid' OR order_row.payment_status = 'refunded' THEN
    RAISE EXCEPTION 'This order already has a final payment status.';
  END IF;

  IF p_approve THEN
    IF payment_row.amount <> order_row.total THEN RAISE EXCEPTION 'Submitted amount no longer matches the order total.'; END IF;
    IF EXISTS (
      SELECT 1 FROM public.payments other WHERE other.order_id = order_row.id AND other.id <> payment_row.id
        AND other.status IN ('paid', 'successful')
    ) THEN RAISE EXCEPTION 'Another payment has already settled this order.'; END IF;
    IF EXISTS (
      SELECT 1 FROM public.payments other WHERE other.id <> payment_row.id
        AND upper(btrim(other.mpesa_receipt_number)) = upper(btrim(payment_row.manual_reference))
        AND other.status IN ('paid', 'successful')
    ) THEN RAISE EXCEPTION 'This receipt has already been confirmed for another payment.'; END IF;

    IF order_row.status IN ('cancelled', 'refunded') THEN
      UPDATE public.payments SET status = 'successful', mpesa_receipt_number = manual_reference,
        result_code = 'MANUAL_VERIFIED', result_description = 'Manually verified against merchant M-Pesa records; late payment resolution required.',
        manual_reviewed_by = p_admin_id, manual_reviewed_at = now(), manual_review_note = trim(p_reason),
        settlement_verified_at = now(), updated_at = now()
      WHERE id = payment_row.id;
      UPDATE public.orders SET payment_status = 'paid', paid_at = coalesce(paid_at, now()),
        amount_paid = greatest(coalesce(amount_paid, 0), payment_row.amount),
        internal_admin_note = concat_ws(E'\n', nullif(internal_admin_note, ''), 'Verified payment arrived after order cancellation; refund or resolution required.'), updated_at = now()
      WHERE id = order_row.id;
      PERFORM public.log_order_activity(order_row.id, 'late_manual_payment_approved',
        'A manually verified M-Pesa payment arrived after this order was cancelled; administrator resolution is required.',
        'administrator', p_admin_id, payment_row.manual_reference, true,
        jsonb_build_object('paymentId', payment_row.id, 'amount', payment_row.amount));
      RETURN jsonb_build_object('status', 'successful', 'latePayment', true, 'duplicate', false, 'orderId', order_row.id, 'orderStatus', order_row.status);
    END IF;

    finalized_count := (SELECT count(*) FROM public.inventory_reservations WHERE order_id = order_row.id AND status = 'finalized');
    IF finalized_count = 0 THEN
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM public.inventory_reservations WHERE order_id = order_row.id AND status = 'active' AND expires_at > now()) THEN
          PERFORM public.reserve_order_stock(order_row.id);
        END IF;
        finalized_count := public.finalize_order_stock(order_row.id);
      EXCEPTION WHEN OTHERS THEN
        finalized_count := 0;
      END;
    END IF;

    UPDATE public.payments SET status = 'successful', mpesa_receipt_number = manual_reference,
      result_code = 'MANUAL_VERIFIED', result_description = 'Manually verified against merchant M-Pesa records.',
      manual_reviewed_by = p_admin_id, manual_reviewed_at = now(), manual_review_note = trim(p_reason),
      settlement_verified_at = now(), updated_at = now()
    WHERE id = payment_row.id;
    UPDATE public.orders SET payment_status = 'paid', status = 'confirmed', paid_at = coalesce(paid_at, now()),
      amount_paid = greatest(coalesce(amount_paid, 0), payment_row.amount),
      internal_admin_note = CASE WHEN finalized_count <= 0
        THEN concat_ws(E'\n', nullif(internal_admin_note, ''), 'Verified M-Pesa reference; inventory allocation requires administrator review.')
        ELSE internal_admin_note END,
      updated_at = now()
    WHERE id = order_row.id;
    UPDATE public.payments SET status = 'cancelled', result_code = 'SUPERSEDED',
      result_description = 'Order was paid by an administrator-verified reference.', updated_at = now()
    WHERE order_id = order_row.id AND id <> payment_row.id
      AND status IN ('initiating', 'pending', 'no_response', 'awaiting_manual_verification');
    PERFORM public.log_order_activity(order_row.id, 'manual_payment_approved',
      'M-Pesa reference was verified by an administrator.', 'administrator', p_admin_id,
      payment_row.manual_reference, true, jsonb_build_object('paymentId', payment_row.id, 'amount', payment_row.amount));
    IF finalized_count <= 0 THEN
      PERFORM public.log_order_activity(order_row.id, 'payment_stock_allocation_review',
        'Verified payment received, but stock allocation requires administrator review.',
        'system', NULL, payment_row.manual_reference, false, jsonb_build_object('paymentId', payment_row.id));
    END IF;
    RETURN jsonb_build_object('status', 'successful', 'duplicate', false, 'orderId', order_row.id);
  END IF;

  UPDATE public.payments SET status = 'failed', result_code = 'MANUAL_REJECTED',
    result_description = 'The submitted M-Pesa reference could not be verified.',
    manual_reviewed_by = p_admin_id, manual_reviewed_at = now(), manual_review_note = trim(p_reason),
    manual_rejection_reason = trim(p_reason), updated_at = now()
  WHERE id = payment_row.id;
  UPDATE public.orders SET payment_status = 'failed', updated_at = now()
  WHERE id = order_row.id AND payment_status = 'awaiting_manual_verification';
  PERFORM public.release_order_stock(order_row.id, 'Manual M-Pesa reference was rejected.');
  PERFORM public.log_order_activity(order_row.id, 'manual_payment_rejected',
    'The submitted M-Pesa reference could not be verified. Please retry or contact support.',
    'administrator', p_admin_id, payment_row.manual_reference, true, '{}'::jsonb);
  RETURN jsonb_build_object('status', 'failed', 'duplicate', false, 'orderId', order_row.id);
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_verified_mpesa_settlement() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_manual_mpesa_reference(uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_manual_mpesa_payment(uuid, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_manual_mpesa_reference(uuid, text, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_manual_mpesa_payment(uuid, uuid, boolean, text) TO service_role;
