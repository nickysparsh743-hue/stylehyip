import { isFinalPaymentStatus, readStkCallback } from './contract.js';

export async function processMpesaCallback(payload, dependencies = {}) {
    const callback = readStkCallback(payload);
    const supabase = dependencies.supabase || (await import('@/lib/supabase/admin')).createSupabaseAdminClient();
    const reconcile = dependencies.reconcilePayment || (await import('./status')).reconcilePayment;
    const { data: payment, error } = await supabase.from('payments')
        .select('id,order_id,status,checkout_request_id,merchant_request_id,result_code,result_description,mpesa_receipt_number')
        .eq('checkout_request_id', callback.checkoutRequestId)
        .maybeSingle();
    if (error) throw error;
    if (!payment) {
        return {
            acknowledged: false,
            reason: 'unknown_checkout_request_id',
            message: 'No payment attempt matches this checkout request.',
        };
    }
    if (callback.merchantRequestId && payment.merchant_request_id !== callback.merchantRequestId) {
        throw new Error('Safaricom merchant request ID does not match the stored payment attempt.');
    }

    if (payment.status === 'successful' || payment.status === 'paid') {
        return { acknowledged: true, duplicate: true, status: 'successful', paymentId: payment.id };
    }
    const result = await reconcile({
        paymentId: payment.id,
        orderId: payment.order_id,
        callback: payload,
    });

    return {
        acknowledged: true,
        status: result?.status || 'no_response',
        paymentId: payment.id,
        resultCode: callback.resultCode,
        duplicate: false,
        reconciliationPending: result?.final === false,
    };
}
