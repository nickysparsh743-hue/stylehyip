import { classifyDarajaResult, interpretStkQueryResponse, isFinalPaymentStatus } from './contract.js';

export async function getPaymentStatus({ paymentId, orderId, supabase: suppliedClient = null }) {
    if (!orderId) throw new Error('Order ID is required.');
    const supabase = suppliedClient || (await import('@/lib/supabase/admin')).createSupabaseAdminClient();
    let paymentQuery = supabase.from('payments').select('*').eq('order_id', orderId);
    if (paymentId) {
        paymentQuery = paymentQuery.eq('id', paymentId);
    } else {
        paymentQuery = paymentQuery.order('created_at', { ascending: false }).limit(1);
    }
    const { data: payment, error } = await paymentQuery.maybeSingle();
    if (error) throw error;
    if (!payment) return null;

    const { data: order, error: orderError } = await supabase.from('orders').select('id,status,payment_status,total,amount_paid,paid_at').eq('id', orderId).maybeSingle();
    if (orderError) throw orderError;

    return { payment, order };
}

function callbackMetadata(payload) {
    const callback = payload?.Body?.stkCallback || payload?.stkCallback || payload;
    const list = callback?.CallbackMetadata?.Item || [];
    const values = Object.fromEntries(list.filter((item) => item?.Name).map((item) => [item.Name, item.Value ?? null]));
    const amount = values.Amount === undefined || values.Amount === null ? null : Number(values.Amount);
    if (amount !== null && (!Number.isInteger(amount) || amount <= 0)) throw new Error('M-Pesa callback has an invalid amount.');
    return {
        amount,
        receipt: values.MpesaReceiptNumber ? String(values.MpesaReceiptNumber).trim().toUpperCase() : null,
        phone: values.PhoneNumber === undefined || values.PhoneNumber === null ? null : String(values.PhoneNumber),
        transactionDate: values.TransactionDate === undefined || values.TransactionDate === null ? null : String(values.TransactionDate),
    };
}

export async function reconcilePayment({ paymentId, orderId, callback = null }, dependencies = {}) {
    if (!orderId) throw new Error('Order ID is required for reconciliation.');
    const supabase = dependencies.supabase || (await import('@/lib/supabase/admin')).createSupabaseAdminClient();
    const lookupPayment = dependencies.getPaymentStatus || getPaymentStatus;
    const querySafaricom = dependencies.queryMpesaStkStatus || (await import('./stkpush')).queryMpesaStkStatus;
    const result = await lookupPayment({ paymentId, orderId, supabase });
    if (!result) return null;
    const { payment, order } = result;

    if (!callback && (order?.payment_status === 'paid' || isFinalPaymentStatus(payment.status))) {
        return {
            paymentId: payment.id,
            orderId: order.id,
            status: order?.payment_status === 'paid' || payment.status === 'paid' ? 'successful' : payment.status,
            resultCode: payment.result_code,
            resultDescription: payment.result_description,
            mpesaReceiptNumber: payment.mpesa_receipt_number,
            orderStatus: order.status,
            final: true,
        };
    }

    if (payment.status === 'initiating' && !payment.checkout_request_id) {
        const ageSeconds = (Date.now() - new Date(payment.created_at).getTime()) / 1000;
        if (ageSeconds < 60) {
            return {
                paymentId: payment.id,
                orderId: order.id,
                status: 'initiating',
                resultCode: payment.result_code,
                resultDescription: 'Safaricom request is still being initiated.',
                orderStatus: order.status,
                final: false,
                manualReferenceAllowed: false,
                retryAfterSeconds: 5,
            };
        }
        const { data: staleStatus, error: staleError } = await supabase.rpc('finish_mpesa_initiation', {
            p_payment_id: payment.id,
            p_definitive_failure: false,
            p_result_description: 'No Safaricom request IDs were recorded; payment requires reconciliation.',
        });
        if (staleError) throw staleError;
        return {
            paymentId: payment.id,
            orderId: order.id,
            status: staleStatus || 'no_response',
            resultCode: 'NO_RESPONSE',
            resultDescription: 'No request ID was recorded, so we cannot query Safaricom. Do not retry; submit your receipt for administrator verification if you paid.',
            orderStatus: order.status,
            final: false,
            manualReferenceAllowed: true,
            retryAfterSeconds: 15,
        };
    }

    const queryableStatuses = callback
        ? ['pending', 'no_response', 'failed', 'cancelled', 'timeout']
        : ['pending', 'no_response'];
    if (!payment.checkout_request_id || !queryableStatuses.includes(payment.status)) {
        return {
            paymentId: payment.id,
            orderId: order.id,
            status: payment.status,
            manualReferenceAllowed: payment.status === 'no_response' && !payment.checkout_request_id,
            resultCode: payment.result_code,
            resultDescription: payment.result_description,
            mpesaReceiptNumber: payment.mpesa_receipt_number,
            orderStatus: order.status,
            final: isFinalPaymentStatus(payment.status),
            retryAfterSeconds: payment.status === 'awaiting_manual_verification' ? 30 : null,
        };
    }

    const { data: claimed, error: claimError } = await supabase.rpc('claim_mpesa_status_query', {
        p_payment_id: payment.id,
        p_min_interval_seconds: 15,
    });
    if (claimError) throw claimError;
    if (!claimed) {
        return {
            paymentId: payment.id,
            orderId: order.id,
            status: payment.status === 'no_response' ? 'no_response' : 'pending',
            manualReferenceAllowed: false,
            resultCode: payment.result_code,
            resultDescription: 'Payment is still being reconciled with Safaricom. Do not send another payment request yet.',
            mpesaReceiptNumber: payment.mpesa_receipt_number,
            orderStatus: order.status,
            final: false,
            retryAfterSeconds: 15,
        };
    }

    try {
        const queried = await querySafaricom({
            checkoutRequestId: payment.checkout_request_id,
            merchantRequestId: payment.merchant_request_id,
        });
        if (queried.status === 'pending') {
            const { error: pendingError } = await supabase.rpc('record_mpesa_query_pending', {
                p_payment_id: payment.id,
                p_result_description: queried.resultDescription || 'Safaricom has not returned a final result yet.',
            });
            if (pendingError) throw pendingError;
            return {
                paymentId: payment.id,
                orderId: order.id,
                status: 'pending',
                manualReferenceAllowed: false,
                resultCode: queried.resultCode,
                resultDescription: queried.resultDescription || 'Safaricom has not returned a final result yet.',
                mpesaReceiptNumber: payment.mpesa_receipt_number,
                orderStatus: order.status,
                final: false,
                retryAfterSeconds: 15,
            };
        }

        const metadata = callback ? callbackMetadata(callback) : {};
        const verifiedAmount = queried.amount ?? metadata.amount ?? null;
        const verifiedReceipt = queried.receipt || metadata.receipt || null;
        if (queried.status === 'successful' && verifiedAmount !== null && verifiedAmount !== Number(payment.amount)) {
            throw new Error('Safaricom amount does not match the stored payment attempt.');
        }
        if (queried.status === 'successful' && (!Number.isSafeInteger(verifiedAmount) || !verifiedReceipt)) {
            const { error: finishError } = await supabase.rpc('finish_mpesa_initiation', {
                p_payment_id: payment.id,
                p_definitive_failure: false,
                p_result_description: 'Safaricom reported success without the amount or M-Pesa receipt required to confirm settlement.',
            });
            if (finishError) throw finishError;
            return {
                paymentId: payment.id,
                orderId: order.id,
                status: 'no_response',
                resultCode: queried.resultCode,
                resultDescription: 'Payment details are still being verified. You can submit your transaction reference for administrator review.',
                orderStatus: order.status,
                final: false,
                manualReferenceAllowed: true,
                retryAfterSeconds: 30,
            };
        }

        const settlement = await supabase.rpc('complete_mpesa_payment_attempt', {
            p_payment_id: payment.id,
            p_checkout_request_id: queried.checkoutRequestId,
            p_merchant_request_id: queried.merchantRequestId,
            p_result_code: queried.resultCode,
            p_result_description: queried.resultDescription || 'Verified by Safaricom STK Query.',
            p_amount: verifiedAmount,
            p_receipt: verifiedReceipt,
            p_phone: queried.phone || metadata.phone || payment.payer_phone || null,
            p_transaction_date: queried.transactionDate || metadata.transactionDate || null,
            p_source: 'query',
        });
        if (settlement.error) throw settlement.error;

        return {
            paymentId: payment.id,
            orderId: order.id,
            status: settlement.data?.status || classifyDarajaResult(queried.resultCode),
            resultCode: queried.resultCode,
            resultDescription: queried.resultDescription,
            mpesaReceiptNumber: queried.receipt || metadata.receipt || payment.mpesa_receipt_number,
            orderStatus: settlement.data?.orderStatus
                || (settlement.data?.latePayment || settlement.data?.duplicateOrderPayment ? order.status : settlement.data?.status === 'successful' ? 'confirmed' : order.status),
            final: settlement.data?.status !== 'no_response',
            retryAfterSeconds: settlement.data?.status === 'no_response' ? 15 : null,
        };
    } catch (error) {
        console.error('M-Pesa reconciliation deferred:', error.message);
        const { error: finishError } = await supabase.rpc('finish_mpesa_initiation', {
            p_payment_id: payment.id,
            p_definitive_failure: false,
            p_result_description: error.message || 'Safaricom status is unavailable; payment is unresolved.',
        });
        if (finishError) throw finishError;
        return {
            paymentId: payment.id,
            orderId: order.id,
            status: 'no_response',
            manualReferenceAllowed: false,
            resultCode: payment.result_code,
            resultDescription: 'Safaricom has not confirmed the result. Your payment is not marked failed; we will keep checking before allowing a retry.',
            mpesaReceiptNumber: payment.mpesa_receipt_number,
            orderStatus: order.status,
            final: false,
            retryAfterSeconds: 15,
        };
    }
}

export function validateQueryResponseForTest(payload, checkoutRequestId, merchantRequestId) {
    return interpretStkQueryResponse(payload, checkoutRequestId, merchantRequestId);
}
