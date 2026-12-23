import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAccessibleOrder } from '@/lib/orders/access';
import { normalizeKenyanPhoneNumber } from '@/lib/mpesa/phone';
import { MpesaResponseError } from '@/lib/mpesa/contract';
import { initiateMpesaStkPush } from '@/lib/mpesa/stkpush';

export async function POST(request) {
    try {
        const payload = await request.json();
        const orderId = String(payload.orderId || '').trim();
        let payerPhone;
        try {
            payerPhone = normalizeKenyanPhoneNumber(String(payload.payerPhone || '').trim());
        } catch (phoneError) {
            return NextResponse.json({ error: phoneError.message }, { status: 400 });
        }

        const order = await getAccessibleOrder({ request, orderId });
        if (!order) return NextResponse.json({ error: 'Order not found or access denied.' }, { status: 404 });
        if (order.payment_status === 'paid') return NextResponse.json({ error: 'This order has already been paid.' }, { status: 409 });
        if (order.payment_status === 'awaiting_manual_verification') {
            return NextResponse.json({ error: 'A manual M-Pesa reference is awaiting review. Do not send another payment.' }, { status: 409 });
        }
        if (['cancelled', 'refunded', 'delivered'].includes(order.status) || (order.expires_at && new Date(order.expires_at).getTime() <= Date.now())) {
            return NextResponse.json({ error: 'This order has expired or been cancelled. Please contact support.' }, { status: 409 });
        }
        const amount = Number(order.total);
        if (!Number.isSafeInteger(amount) || amount <= 0) return NextResponse.json({ error: 'The order amount is invalid.' }, { status: 400 });

        const supabase = createSupabaseAdminClient();
        const { data: attempt, error: beginError } = await supabase.rpc('begin_mpesa_payment_attempt', {
            p_order_id: order.id,
            p_phone: payerPhone,
        });
        if (beginError) {
            const status = /already been paid|awaiting|expired|cancelled|not found|unresolved/i.test(beginError.message || '') ? 409 : 500;
            return NextResponse.json({ error: beginError.message || 'Unable to reserve a payment attempt.' }, { status });
        }
        if (!attempt?.created) {
            return NextResponse.json({
                success: true,
                paymentId: attempt.paymentId,
                status: attempt.status,
                checkoutRequestId: attempt.checkoutRequestId,
                message: attempt.status === 'initiating'
                    ? 'A payment request is being initiated. Wait for its status before trying again.'
                    : attempt.status === 'no_response' && !attempt.checkoutRequestId
                        ? 'No request ID was recorded, so we cannot query Safaricom. Do not retry; submit your receipt for administrator verification if you paid.'
                        : 'A previous request is unresolved. We are checking with Safaricom; do not make another payment yet.',
                retryAfterSeconds: 15,
                manualReferenceAllowed: attempt.status === 'no_response' && !attempt.checkoutRequestId,
            });
        }

        try {
            const result = await initiateMpesaStkPush({
                orderId: order.id,
                amount,
                phoneNumber: payerPhone,
                accountReference: order.order_reference || `ORDER-${order.id.slice(0, 8).toUpperCase()}`,
                transactionDesc: `Payment for ${order.order_reference || order.id.slice(0, 8)}`,
            });
            const { data: recorded, error: recordError } = await supabase.rpc('record_mpesa_stk_response', {
                p_payment_id: attempt.paymentId,
                p_checkout_request_id: result.checkoutRequestId,
                p_merchant_request_id: result.merchantRequestId,
                p_description: result.responseDescription,
            });
            if (recordError) throw recordError;
            if (!recorded) throw new Error('Safaricom accepted the request, but the payment attempt could not be safely recorded. Contact support before retrying.');

            return NextResponse.json({
                success: true,
                paymentId: attempt.paymentId,
                status: 'pending',
                checkoutRequestId: result.checkoutRequestId,
                message: result.customerMessage,
            });
        } catch (error) {
            const definitive = error instanceof MpesaResponseError && error.definitive;
            const { data: outcome, error: finishError } = await supabase.rpc('finish_mpesa_initiation', {
                p_payment_id: attempt.paymentId,
                p_definitive_failure: definitive,
                p_result_description: error.message || 'No definitive response was received from Safaricom.',
            });
            if (finishError) console.error('Unable to record STK initiation outcome:', finishError.message);
            if (outcome === 'successful') {
                return NextResponse.json({ success: true, paymentId: attempt.paymentId, status: 'successful', message: 'Safaricom verified your payment.' });
            }
            if (definitive) {
                return NextResponse.json({
                    success: false,
                    paymentId: attempt.paymentId,
                    status: 'failed',
                    error: error.message || 'Safaricom rejected the payment request. You can try again.',
                }, { status: 502 });
            }
            return NextResponse.json({
                success: true,
                paymentId: attempt.paymentId,
                status: outcome || 'no_response',
                message: 'We could not confirm whether Safaricom accepted the request. Do not retry yet; we will reconcile its status first.',
                retryAfterSeconds: 15,
                manualReferenceAllowed: outcome === 'no_response',
            }, { status: 202 });
        }
    } catch (error) {
        console.error('M-Pesa payment initiation failed:', error);
        return NextResponse.json({ error: error.message || 'Unable to start M-Pesa payment.' }, { status: 500 });
    }
}
