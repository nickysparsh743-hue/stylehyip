import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/services/customer-admin.service';

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { data, error } = await auth.admin.from('payments')
        .select('id,order_id,manual_reference,amount,payer_phone,phone_number,status,created_at,order:orders(order_reference,customer_name,total,phone,payment_status,status)')
        .eq('status', 'awaiting_manual_verification')
        .order('created_at', { ascending: true });
    if (error) return NextResponse.json({ error: error.message || 'Unable to load payment references.' }, { status: 500 });
    return NextResponse.json({ submissions: data || [] });
}

export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const payload = await request.json();
        const paymentId = String(payload.paymentId || '');
        const action = String(payload.action || '');
        const reason = String(payload.reason || '').trim().slice(0, 1000);
        if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return NextResponse.json({ error: 'A valid payment ID is required.' }, { status: 400 });
        if (!['approve', 'reject'].includes(action)) return NextResponse.json({ error: 'Choose approve or reject.' }, { status: 400 });
        if (reason.length < 8) return NextResponse.json({ error: 'Enter the merchant-record verification note or rejection reason (at least 8 characters).' }, { status: 400 });

        const { data, error } = await auth.admin.rpc('review_manual_mpesa_payment', {
            p_payment_id: paymentId,
            p_admin_id: auth.user.id,
            p_approve: action === 'approve',
            p_reason: reason,
        });
        if (error) return NextResponse.json({ error: error.message || 'Unable to review this payment.' }, { status: 409 });
        return NextResponse.json({ success: true, status: data?.status || (action === 'approve' ? 'successful' : 'failed') });
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Unable to review this payment.' }, { status: 400 });
    }
}
