import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createPasswordFlowToken, PASSWORD_FLOW_COOKIE, verifyPasswordFlowToken } from '@/lib/auth/password-flow';
import { isStrongPassword } from '@/lib/auth/password';
import { normalizeEmail } from '@/lib/services/customer-admin.service';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request) {
    let payload;
    try {
        payload = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }

    const password = typeof payload.password === 'string' ? payload.password : '';
    const confirmation = typeof payload.confirmation === 'string' ? payload.confirmation : '';
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user?.id || !user.email) return NextResponse.json({ error: 'This password link is invalid or expired. Request a new one.' }, { status: 401 });
    if (!isStrongPassword(password)) return NextResponse.json({ error: 'Use 12–128 characters with uppercase and lowercase letters and a number.' }, { status: 400 });
    if (password !== confirmation) return NextResponse.json({ error: 'The passwords do not match.' }, { status: 400 });

    const cookieStore = await cookies();
    const flow = verifyPasswordFlowToken(cookieStore.get(PASSWORD_FLOW_COOKIE)?.value, user.id);
    if (!flow || flow.type !== payload.flow) return NextResponse.json({ error: 'This password link is invalid or expired. Request a new one.' }, { status: 401 });

    const admin = createSupabaseAdminClient();
    const { data: profile, error: profileError } = await admin.from('profiles')
        .select('id,role,account_status,is_active,deleted_at')
        .eq('id', user.id)
        .maybeSingle();
    if (profileError || !profile || profile.deleted_at) return NextResponse.json({ error: 'This account could not be verified.' }, { status: 403 });

    if (flow.type === 'activation') {
        if (profile.account_status !== 'pending_verification') {
            return NextResponse.json({ error: 'This account is not awaiting activation. Request a new link if needed.' }, { status: 409 });
        }

        const now = new Date().toISOString();
        const { data: invitation, error: invitationError } = await admin.from('customer_invitations')
            .select('id,email,role,status,expires_at')
            .eq('id', flow.invitationId)
            .eq('status', 'pending')
            .gt('expires_at', now)
            .maybeSingle();
        if (invitationError || !invitation || normalizeEmail(invitation.email) !== normalizeEmail(user.email)) {
            return NextResponse.json({ error: 'This activation link is invalid or expired. Ask the store team to send a new one.' }, { status: 401 });
        }

        // Claim the invitation before updating Auth; a failed Auth update releases it for a safe retry.
        const { data: claimed, error: claimError } = await admin.from('customer_invitations')
            .update({ status: 'accepted', accepted_at: now, updated_at: now })
            .eq('id', invitation.id)
            .eq('status', 'pending')
            .gt('expires_at', now)
            .select('id')
            .maybeSingle();
        if (claimError || !claimed) return NextResponse.json({ error: 'This activation link has already been used or expired.' }, { status: 409 });

        const { error: passwordError } = await supabase.auth.updateUser({ password });
        if (passwordError) {
            await admin.from('customer_invitations').update({ status: 'pending', accepted_at: null, updated_at: new Date().toISOString() }).eq('id', invitation.id).eq('status', 'accepted');
            return NextResponse.json({ error: 'Unable to save the password. Please try again.' }, { status: 400 });
        }

        const { data: activated, error: activateError } = await admin.from('profiles').update({
            role: invitation.role === 'admin' ? 'admin' : 'customer',
            account_status: 'active',
            is_active: true,
            updated_at: new Date().toISOString(),
        }).eq('id', user.id).eq('account_status', 'pending_verification').select('id').maybeSingle();
        if (activateError || !activated) {
            await admin.from('customer_invitations').update({ status: 'pending', accepted_at: null, updated_at: new Date().toISOString() }).eq('id', invitation.id).eq('status', 'accepted');
            return NextResponse.json({ error: 'Password saved, but account activation needs to be retried. Please submit again.' }, { status: 500 });
        }
        const { data: authData } = await admin.auth.admin.getUserById(user.id);
        const userMetadata = { ...(authData?.user?.user_metadata || {}) };
        delete userMetadata.activation_invitation_id;
        await admin.auth.admin.updateUserById(user.id, { user_metadata: userMetadata });
    } else {
        if (profile.account_status === 'banned' || profile.account_status === 'pending_verification') {
            return NextResponse.json({ error: 'This account cannot use password recovery. Contact the store team.' }, { status: 403 });
        }
        const { error: passwordError } = await supabase.auth.updateUser({ password });
        if (passwordError) return NextResponse.json({ error: 'Unable to update your password. Request a new password link and try again.' }, { status: 400 });
    }

    cookieStore.set(PASSWORD_FLOW_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth', maxAge: 0 });
    return NextResponse.json({ success: true });
}
