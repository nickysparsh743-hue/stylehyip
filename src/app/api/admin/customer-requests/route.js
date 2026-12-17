import { NextResponse } from 'next/server';
import { requireAdmin, logActivity, normalizeEmail } from '@/lib/services/customer-admin.service';
import { createActivationInvitation, findAuthUserByEmail, resendActivationInvitation } from '@/lib/services/auth-invitation.service';

export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const url = new URL(request.url);
    const status = url.searchParams.get('status') || '';
    const search = url.searchParams.get('search')?.trim().toLowerCase() || '';
    let query = auth.admin.from('customer_requests').select('*').order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const requests = (data || []).filter((item) => !search || [item.full_name, item.email, item.phone].some((value) => String(value || '').toLowerCase().includes(search)));
    return NextResponse.json({ requests });
}

export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const payload = await request.json();
    const id = String(payload.id || '');
    const action = String(payload.action || '');
    if (!id) return NextResponse.json({ error: 'Request ID is required.' }, { status: 400 });

    const { data: customerRequest } = await auth.admin.from('customer_requests').select('*').eq('id', id).maybeSingle();
    if (!customerRequest) return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
    if (customerRequest.status !== 'pending') return NextResponse.json({ error: 'This request has already been reviewed.' }, { status: 409 });

    if (action === 'declined') {
        const { error } = await auth.admin.from('customer_requests').update({ status: 'declined', reviewed_by: auth.user.id, reviewed_at: new Date().toISOString(), admin_note: payload.reason || null, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        await logActivity(auth.admin, { action: 'account_request_declined', reason: payload.reason || null, details: { requestId: id, email: customerRequest.email } });
        return NextResponse.json({ success: true });
    }

    if (action === 'cancelled') {
        await auth.admin.from('customer_requests').update({ status: 'cancelled', reviewed_by: auth.user.id, reviewed_at: new Date().toISOString(), admin_note: payload.reason || null, updated_at: new Date().toISOString() }).eq('id', id);
        await logActivity(auth.admin, { action: 'account_request_cancelled', reason: payload.reason || null, details: { requestId: id } });
        return NextResponse.json({ success: true });
    }

    if (action !== 'approved') return NextResponse.json({ error: 'Invalid review action.' }, { status: 400 });

    const email = normalizeEmail(customerRequest.email);
    let existingAuth;
    try {
        existingAuth = await findAuthUserByEmail(auth.admin, email);
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Unable to verify this email.' }, { status: 503 });
    }
    let existingProfile = null;
    if (existingAuth) {
        const { data: profile } = await auth.admin.from('profiles').select('account_status').eq('id', existingAuth.id).maybeSingle();
        existingProfile = profile;
        if (existingProfile?.account_status !== 'pending_verification') {
            return NextResponse.json({ error: 'An active account already exists for this applicant.' }, { status: 409 });
        }
    }

    let invitation;
    let invited;
    try {
        let result;
        if (existingAuth) {
            const { data: pendingInvitation, error: pendingInvitationError } = await auth.admin.from('customer_invitations')
                .select('*').eq('email', email).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle();
            if (pendingInvitationError) throw pendingInvitationError;
            result = pendingInvitation
                ? await resendActivationInvitation(auth.admin, request, pendingInvitation)
                : await createActivationInvitation(auth.admin, request, {
                    email,
                    fullName: customerRequest.full_name,
                    phone: customerRequest.phone,
                    role: 'customer',
                    invitedBy: auth.user.id,
                    existingUser: existingAuth,
                });
        } else {
            result = await createActivationInvitation(auth.admin, request, {
                email,
                fullName: customerRequest.full_name,
                phone: customerRequest.phone,
                role: 'customer',
                invitedBy: auth.user.id,
            });
        }
        invitation = result.invitation;
        invited = result.user;
    } catch (error) {
        await auth.admin.from('customer_requests').update({ admin_note: `Approval attempted but invitation failed: ${error.message}`, updated_at: new Date().toISOString() }).eq('id', id);
        return NextResponse.json({ error: error.message || 'Unable to send activation invitation.', retryable: true }, { status: 502 });
    }

    const { error: updateError } = await auth.admin.from('customer_requests').update({ status: 'approved', reviewed_by: auth.user.id, reviewed_at: new Date().toISOString(), admin_note: payload.reason || null, updated_at: new Date().toISOString() }).eq('id', id);
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

    await logActivity(auth.admin, { action: 'account_request_approved', details: { requestId: id, email, authUserId: invited?.id || null, invitationId: invitation.id } });
    return NextResponse.json({ success: true });
}
