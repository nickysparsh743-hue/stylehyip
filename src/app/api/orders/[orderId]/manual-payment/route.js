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
        const reference = normalizeManualMpesaReference(payload.reference);
        const amount = Number(payload.amount);
        if (!Number.isSafeInteger(amount) || amount !== Number(order.total)) {
            return NextResponse.json({ error: 'The submitted amount must exactly match the order total.' }, { status: 400 });
        }
        const phone = normalizeKenyanPhoneNumber(String(payload.phone || order.phone || '').trim());

        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase.rpc('submit_manual_mpesa_reference', {
            p_order_id: order.id,
            p_reference: reference,
            p_amount: amount,
            p_phone: phone,
        });
        if (error) {
            const status = /already|unresolved|not eligible|awaiting|check its status/i.test(error.message || '') ? 409 : 400;
            return NextResponse.json({ error: error.message || 'Unable to submit this M-Pesa reference.' }, { status });
        }
        return NextResponse.json({ success: true, paymentId: data.paymentId, status: data.status, duplicate: data.duplicate });
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Unable to submit this M-Pesa reference.' }, { status: 400 });
    }
}
