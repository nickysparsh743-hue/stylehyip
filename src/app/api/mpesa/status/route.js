import { NextResponse } from 'next/server';
import { getPaymentStatus, reconcilePayment } from '@/lib/mpesa/status';
import { getAccessibleOrder } from '@/lib/orders/access';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const orderId = searchParams.get('orderId');

        if (!orderId) {
            return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
        }

        const accessibleOrder = await getAccessibleOrder({ request, orderId });
        if (!accessibleOrder) {
            return NextResponse.json({ error: 'Order not found or access denied.' }, { status: 404 });
        }

        const result = await getPaymentStatus({ orderId });

        if (!result) {
            return NextResponse.json({ success: true, status: 'unknown', payment: null, order: null, final: true });
        }

        if (result.payment.order_id !== accessibleOrder.id) {
            return NextResponse.json({ error: 'Payment does not belong to this order.' }, { status: 404 });
        }

        const status = await reconcilePayment({ orderId: accessibleOrder.id });
        if (!status) return NextResponse.json({ error: 'Payment attempt not found.' }, { status: 404 });

        return NextResponse.json({
            success: true,
            status: status.status,
            amount: result.payment.amount,
            mpesaReceiptNumber: status.mpesaReceiptNumber || result.payment.mpesa_receipt_number,
            orderStatus: status.orderStatus || result.order?.status || null,
            orderPaymentStatus: result.order?.payment_status || null,
            final: status.final,
            retryAfterSeconds: status.retryAfterSeconds || null,
            manualReferenceAllowed: status.manualReferenceAllowed === true,
            createdAt: result.payment.created_at,
        });
    } catch (error) {
        console.error('Payment status lookup failed:', error);
        return NextResponse.json({ error: 'We are temporarily unable to check your payment. Please try again shortly.' }, { status: 500 });
    }
}
