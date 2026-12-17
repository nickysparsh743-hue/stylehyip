import { NextResponse } from 'next/server';
import { requireAdmin, logActivity, normalizeEmail } from '@/lib/services/customer-admin.service';
import { resendActivationInvitation } from '@/lib/services/auth-invitation.service';

export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const url = new URL(request.url);
    const status = url.searchParams.get('status') || '';
    let query = auth.admin.from('customer_invitations').select('*').order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const now = Date.now();
    return NextResponse.json({ invitations: (data || []).map((item) => ({ ...item, isExpired: item.status === 'pending' && new Date(item.expires_at).getTime() < now })) });
}

export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const payload = await request.json();
    const id = String(payload.id || '');
    const action = String(payload.action || '');
    if (!id) return NextResponse.json({ error: 'Invitation ID is required.' }, { status: 400 });

    const { data: invitation } = await auth.admin.from('customer_invitations').select('*').eq('id', id).maybeSingle();
    if (!invitation) return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });

    if (action === 'cancel') {
        await auth.admin.from('customer_invitations').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', id);
        await logActivity(auth.admin, { action: 'invitation_cancelled', reason: payload.reason || null, details: { invitationId: id, email: invitation.email } });
        return NextResponse.json({ success: true });
    }

    if (action === 'resend') {
        if (invitation.status !== 'pending') return NextResponse.json({ error: 'Only pending invitations can be resent.' }, { status: 409 });
        try {
            const result = await resendActivationInvitation(auth.admin, request, invitation);
            await logActivity(auth.admin, { userId: result.user?.id || null, action: 'invitation_resent', details: { previousInvitationId: id, invitationId: result.invitation.id, email: normalizeEmail(invitation.email) } });
            return NextResponse.json({ success: true });
        } catch (error) {
            return NextResponse.json({ error: error.message || 'Unable to resend the invitation.' }, { status: 502 });
        }
    }

    return NextResponse.json({ error: 'Invalid invitation action.' }, { status: 400 });
}
