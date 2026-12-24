import { NextResponse } from 'next/server';
import { getAccessibleOrder } from '@/lib/orders/access';
import { normalizeManualMpesaReference } from '@/lib/mpesa/contract';
import { normalizeKenyanPhoneNumber } from '@/lib/mpesa/phone';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(request, { params }) {
    try {
        const { orderId } = await params;
        const order = await getAccessibleOrder({ request, orderId });
        if (!order) return NextResponse.json({ error: 'Order not found or access denied.' }, { status: 404 });
        if (order.payment_status === 'paid') return NextResponse.json({ error: 'This order is already paid.' }, { status: 409 });

        const payload = await request.json();
        let reference;
        try {
            reference = normalizeManualMpesaReference(payload.reference);
        } catch {
            return NextResponse.json({
                code: 'INVALID_REFERENCE',
                error: 'The reference number entered appears invalid. Please check your M-Pesa confirmation message.',
            }, { status: 400 });
        }
        const phone = normalizeKenyanPhoneNumber(String(payload.phone || order.phone || '').trim());

        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase.rpc('submit_manual_mpesa_reference', {
            p_order_id: order.id,
            p_reference: reference,
            p_amount: Number(order.total),
            p_phone: phone,
        });
        if (error) {
            const alreadyUsed = /already been (submitted|used)|already associated|uq_payments_(manual_reference|successful_receipt)/i.test(error.message || '');
            const status = /already|not eligible|awaiting|check its status/i.test(error.message || '') ? 409 : 400;
            return NextResponse.json({
                code: alreadyUsed ? 'ALREADY_USED' : 'TEMPORARY_FAILURE',
                error: alreadyUsed
                    ? 'This transaction has already been associated with an order.'
                    : "We're temporarily unable to verify your payment. Please try again later or contact customer support.",
            }, { status });
        }
        return NextResponse.json({ success: true, status: data.status, duplicate: data.duplicate, manualReview: true });
    } catch (error) {
        console.error('M-Pesa reference submission failed:', error);
        return NextResponse.json({
            code: 'TEMPORARY_FAILURE',
            error: "We're temporarily unable to verify your payment. Please try again later or contact customer support.",
        }, { status: 500 });
    }
}
