import { NextResponse } from 'next/server';
import { getPaymentStatus, reconcilePayment } from '@/lib/mpesa/status';
import { getAccessibleOrder } from '@/lib/orders/access';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const paymentId = searchParams.get('paymentId');
        const orderId = searchParams.get('orderId');

        if (!orderId) {
            return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
        }

        const accessibleOrder = await getAccessibleOrder({ request, orderId });
        if (!accessibleOrder) {
            return NextResponse.json({ error: 'Order not found or access denied.' }, { status: 404 });
        }

        if (paymentId && !/^[0-9a-fA-F-]{36}$/.test(paymentId)) {
            return NextResponse.json({ error: 'Payment ID must be a valid UUID.' }, { status: 400 });
        }

        const result = await getPaymentStatus({ paymentId, orderId });

        if (!result) {
            return NextResponse.json({ success: true, status: 'unknown', payment: null, order: null, final: true });
        }

        if (result.payment.order_id !== accessibleOrder.id) {
            return NextResponse.json({ error: 'Payment does not belong to this order.' }, { status: 404 });
        }

        const status = await reconcilePayment({ paymentId: result.payment.id, orderId: accessibleOrder.id });
        if (!status) return NextResponse.json({ error: 'Payment attempt not found.' }, { status: 404 });

        return NextResponse.json({
            success: true,
            paymentId: status.paymentId,
            orderId: status.orderId,
            status: status.status,
            amount: result.payment.amount,
            checkoutRequestId: result.payment.checkout_request_id,
            merchantRequestId: result.payment.merchant_request_id,
            mpesaReceiptNumber: status.mpesaReceiptNumber || result.payment.mpesa_receipt_number,
            phoneNumber: result.payment.phone_number || result.payment.payer_phone,
            transactionDate: result.payment.transaction_date,
            orderStatus: status.orderStatus || result.order?.status || null,
            orderPaymentStatus: result.order?.payment_status || null,
            resultCode: status.resultCode || result.payment.result_code,
            resultDescription: status.resultDescription || result.payment.result_description,
            final: status.final,
            retryAfterSeconds: status.retryAfterSeconds || null,
            manualReferenceAllowed: status.manualReferenceAllowed === true,
        });
    } catch (error) {
        console.error('Payment status lookup failed:', error);
        return NextResponse.json({ error: error.message || 'Unable to check payment status.' }, { status: 500 });
    }
}
