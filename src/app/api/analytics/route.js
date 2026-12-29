import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const allowedEvents = new Set([
    'page_view', 'product_view', 'add_to_cart', 'remove_from_cart',
    'checkout_initiated', 'payment_initiated', 'purchase',
]);

export async function POST(request) {
    try {
        const payload = await request.json();
        const eventName = String(payload?.eventName || '').trim();
        if (!allowedEvents.has(eventName)) return NextResponse.json({ error: 'Invalid analytics event.' }, { status: 400 });

        const sessionId = String(payload?.sessionId || '').trim().slice(0, 100);
        const pagePath = String(payload?.pagePath || '').trim().slice(0, 500);
        const paymentMethod = payload?.paymentMethod ? String(payload.paymentMethod).trim().slice(0, 50) : null;
        const value = payload?.value === undefined ? null : Math.max(0, Math.round(Number(payload.value) || 0));
        const quantity = payload?.quantity === undefined ? null : Math.max(0, Math.round(Number(payload.quantity) || 0));

        const admin = createSupabaseAdminClient();
        const { error } = await admin.from('analytics_events').insert({
            event_name: eventName,
            session_id: sessionId || null,
            page_path: pagePath || null,
            product_id: payload?.productId ? String(payload.productId).slice(0, 100) : null,
            order_id: payload?.orderId ? String(payload.orderId).slice(0, 100) : null,
            category_id: payload?.categoryId ? String(payload.categoryId).slice(0, 100) : null,
            payment_method: paymentMethod,
            value,
            quantity,
            metadata: {},
        });
        if (error) throw error;
        return NextResponse.json({ recorded: true });
    } catch (error) {
        return NextResponse.json({ error: 'Unable to record analytics event.' }, { status: 500 });
    }
}
