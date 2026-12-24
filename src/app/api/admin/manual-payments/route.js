import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/services/customer-admin.service';

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { data, error } = await auth.admin.from('payments')
        .select('id,order_id,manual_reference,amount,payer_phone,phone_number,status,created_at,order:orders(order_reference,customer_name,total,phone,payment_status,status)')
        .eq('status', 'awaiting_manual_verification')
        .order('created_at', { ascending: true });
    if (error) {
        console.error('Unable to load administrator M-Pesa review queue:', error);
        return NextResponse.json({ error: 'Unable to load payment references.' }, { status: 500 });
    }

    const submissions = data || [];
    const orderIds = [...new Set(submissions.map((submission) => submission.order_id))];
    if (!orderIds.length) return NextResponse.json({ submissions: [] });

    const [{ data: attempts, error: attemptsError }, { data: history, error: historyError }] = await Promise.all([
        auth.admin.from('payments')
            .select('order_id,status,amount,payer_phone,phone_number,checkout_request_id,merchant_request_id,result_code,result_description,created_at,updated_at')
            .in('order_id', orderIds)
            .order('created_at', { ascending: true }),
        auth.admin.from('order_activity')
            .select('order_id,event_type,description,actor_type,actor_id,reference,created_at')
            .in('order_id', orderIds)
            .in('event_type', ['manual_payment_submitted', 'manual_payment_approved', 'manual_payment_rejected', 'late_manual_payment_approved'])
            .order('created_at', { ascending: true }),
    ]);
    if (attemptsError || historyError) {
        console.error('Unable to load M-Pesa verification history:', attemptsError || historyError);
        return NextResponse.json({ error: 'Unable to load payment verification history.' }, { status: 500 });
    }

    return NextResponse.json({
        submissions: submissions.map((submission) => ({
            ...submission,
            attempts: (attempts || []).filter((attempt) => attempt.order_id === submission.order_id),
            verificationHistory: (history || []).filter((event) => event.order_id === submission.order_id),
        })),
    });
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
        if (reason.length < (action === 'approve' ? 20 : 8)) {
            return NextResponse.json({
                error: action === 'approve'
                    ? 'For approval, record at least 20 characters describing the merchant-record evidence.'
                    : 'Enter a rejection reason of at least 8 characters.'
            }, { status: 400 });
        }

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
