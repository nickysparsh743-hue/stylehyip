import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createPasswordFlowToken, PASSWORD_FLOW_COOKIE } from '@/lib/auth/password-flow';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

function invalidLink(request) {
    return NextResponse.redirect(new URL('/update-password?error=invalid-link', request.url));
}

export async function GET(request) {
    const url = new URL(request.url);
    const tokenHash = url.searchParams.get('token_hash');
    const code = url.searchParams.get('code');
    const tokenType = url.searchParams.get('type');
    const requestedFlow = url.searchParams.get('flow');
    const invitationId = url.searchParams.get('invitationId');
    let flow = tokenType === 'invite'
        ? 'activation'
        : tokenType === 'recovery' && (requestedFlow === 'activation' || Boolean(invitationId))
            ? 'activation'
            : tokenType === 'recovery'
                ? 'recovery'
                : requestedFlow;

    if (!['activation', 'recovery'].includes(flow)) return invalidLink(request);
    if (flow === 'activation' && !invitationId) return invalidLink(request);
    if (tokenHash && !['invite', 'recovery'].includes(tokenType)) return invalidLink(request);

    const supabase = await createSupabaseServerClient();
    let authError;
    if (tokenHash) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tokenType });
        authError = error;
    } else if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        authError = error;
    } else {
        return invalidLink(request);
    }

    if (authError) return invalidLink(request);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user?.id || !user.email) return invalidLink(request);

    if (flow === 'activation') {
        const admin = createSupabaseAdminClient();
        const { data: invitation, error } = await admin.from('customer_invitations')
            .select('id,email,status,expires_at')
            .eq('id', invitationId)
            .maybeSingle();
        const valid = !error && invitation
            && invitation.status === 'pending'
            && new Date(invitation.expires_at).getTime() > Date.now()
            && invitation.email.trim().toLowerCase() === user.email.trim().toLowerCase();
        if (!valid) {
            if (tokenType === 'recovery') {
                const { data: profile } = await admin.from('profiles').select('account_status,is_active').eq('id', user.id).maybeSingle();
                if (profile?.account_status === 'active' && profile.is_active !== false) flow = 'recovery';
                else {
                    await supabase.auth.signOut({ scope: 'local' });
                    return invalidLink(request);
                }
            } else {
                await supabase.auth.signOut({ scope: 'local' });
                return invalidLink(request);
            }
        }
    }

    const cookieStore = await cookies();
    cookieStore.set(PASSWORD_FLOW_COOKIE, createPasswordFlowToken({ type: flow, userId: user.id, invitationId: flow === 'activation' ? invitationId : null }), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/api/auth',
        maxAge: 15 * 60,
    });

    return NextResponse.redirect(new URL(`/update-password?flow=${flow}`, request.url));
}
