import { NextResponse } from 'next/server';
import { requireAdmin, logActivity, normalizeEmail, validateEmail } from '@/lib/services/customer-admin.service';
import { createActivationInvitation, findAuthUserByEmail, listAuthUsers, resendActivationInvitation } from '@/lib/services/auth-invitation.service';
import { getAuthCallbackUrl } from '@/lib/auth/password-flow';

export async function GET(request) {
  const auth = await requireAdmin();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const role = url.searchParams.get('role') || '';
  const status = url.searchParams.get('status') || '';
  const search = url.searchParams.get('search')?.trim().toLowerCase() || '';

  const [{ data: profiles, error }, authUsers, { data: invitations, error: invitationError }, { data: approvedRequests, error: requestsError }] = await Promise.all([
    auth.admin.from('profiles').select('*').order('created_at', { ascending: false }),
    listAuthUsers(auth.admin),
    auth.admin.from('customer_invitations').select('*').order('created_at', { ascending: false }),
    auth.admin.from('customer_requests').select('email,status,created_at').eq('status', 'approved').order('created_at', { ascending: false }),
  ]);

  if (error || invitationError || requestsError) return NextResponse.json({ error: error?.message || invitationError?.message || requestsError?.message || 'Unable to load account statuses.' }, { status: 500 });
  const authMap = new Map(authUsers.map((item) => [item.id, item]));
  const invitationMap = new Map();
  const approvedRequestMap = new Set();
  for (const request of approvedRequests || []) approvedRequestMap.add(normalizeEmail(request.email));
  for (const invitation of invitations || []) {
    if (!invitationMap.has(normalizeEmail(invitation.email))) invitationMap.set(normalizeEmail(invitation.email), invitation);
  }
  let users = (profiles || []).map((profile) => {
    const authUser = authMap.get(profile.id);
    const email = normalizeEmail(authUser?.email);
    const invitation = invitationMap.get(email);
    const approved = approvedRequestMap.has(email) || Boolean(invitation);
    const emailVerified = Boolean(authUser?.email_confirmed_at);
    const passwordSet = profile.account_status === 'active' && profile.is_active !== false && invitation?.status !== 'pending';
    return {
      ...profile,
      email: authUser?.email || '',
      email_verified: emailVerified,
      email_confirmed_at: authUser?.email_confirmed_at || null,
      invitation_status: invitation?.status || null,
      invitation_expires_at: invitation?.expires_at || null,
      invitation_sent_at: invitation?.created_at || null,
      approval_status: approved ? 'approved' : 'pending',
      password_set: passwordSet,
      activation_status: profile.account_status === 'blocked' || profile.account_status === 'banned'
        ? profile.account_status
        : invitation?.status === 'pending' && new Date(invitation.expires_at).getTime() > Date.now()
          ? 'invitation_sent'
          : profile.account_status === 'pending_verification'
            ? approved ? 'password_not_set' : 'pending_approval'
            : 'active',
      last_login_at: authUser?.last_sign_in_at || profile.last_login_at,
    };
  });

  if (role) users = users.filter((item) => item.role === role);
  if (status) users = users.filter((item) => (item.account_status || 'active') === status);
  if (search) users = users.filter((item) => [item.full_name, item.email, item.phone].some((value) => String(value || '').toLowerCase().includes(search)));

  return NextResponse.json({ users });
}

export async function POST(request) {
  const auth = await requireAdmin();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const payload = await request.json();
  const email = normalizeEmail(payload.email);
  const fullName = String(payload.fullName || '').trim();
  const phone = String(payload.phone || '').trim();
  const role = payload.role === 'admin' ? 'admin' : 'customer';

  if (!validateEmail(email) || !fullName) {
    return NextResponse.json({ error: 'A valid email and full name are required.' }, { status: 400 });
  }

  let existingAuth;
  try {
    existingAuth = await findAuthUserByEmail(auth.admin, email);
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Unable to verify this email.' }, { status: 503 });
  }
  if (existingAuth) {
    return NextResponse.json({ error: 'An account already exists for this email.' }, { status: 409 });
  }

  const { data: pending } = await auth.admin.from('customer_invitations').select('id').eq('email', email).eq('status', 'pending').maybeSingle();
  if (pending) return NextResponse.json({ error: 'A pending invitation already exists for this email.' }, { status: 409 });

  try {
    const { invitation, user } = await createActivationInvitation(auth.admin, request, { email, fullName, phone, role, invitedBy: auth.user.id });
    await logActivity(auth.admin, { userId: user?.id || null, action: 'customer_invited', details: { email, role, invitationId: invitation.id } });
    return NextResponse.json({ invitation, user });
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Unable to send invitation.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  const auth = await requireAdmin();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const payload = await request.json();
  const userId = String(payload.userId || '');
  const action = String(payload.action || '');
  if (!userId) return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });

  if (userId === auth.user.id && ['ban', 'delete', 'role_customer', 'role_admin'].includes(action)) {
    return NextResponse.json({ error: 'You cannot remove or restrict your own administrator access.' }, { status: 409 });
  }

  const { data: target } = await auth.admin.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (!target) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });

  if (action === 'send_activation_invitation' || action === 'resend_activation_invitation') {
    if (target.role !== 'customer' || target.account_status !== 'pending_verification' || target.deleted_at) {
      return NextResponse.json({ error: 'Only an approved account awaiting password setup can receive an activation invitation.' }, { status: 409 });
    }
    const { data: authData, error: authUserError } = await auth.admin.auth.admin.getUserById(userId);
    if (authUserError || !authData?.user?.email) return NextResponse.json({ error: 'Authentication account not found.' }, { status: 404 });
    const { data: pendingInvitation, error: invitationError } = await auth.admin.from('customer_invitations')
      .select('*').eq('email', normalizeEmail(authData.user.email)).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (invitationError) return NextResponse.json({ error: invitationError.message }, { status: 500 });
    const [{ data: approvedRequest }, { data: priorInvitation }] = await Promise.all([
      auth.admin.from('customer_requests').select('id').eq('email', normalizeEmail(authData.user.email)).eq('status', 'approved').limit(1).maybeSingle(),
      auth.admin.from('customer_invitations').select('id').eq('email', normalizeEmail(authData.user.email)).limit(1).maybeSingle(),
    ]);
    if (!pendingInvitation && !approvedRequest && !priorInvitation) {
      return NextResponse.json({ error: 'This account has not been approved by an administrator.' }, { status: 403 });
    }
    try {
      const result = pendingInvitation && action === 'resend_activation_invitation'
        ? await resendActivationInvitation(auth.admin, request, pendingInvitation)
        : pendingInvitation
          ? { invitation: pendingInvitation, user: authData.user }
          : await createActivationInvitation(auth.admin, request, {
              email: authData.user.email,
              fullName: target.full_name,
              phone: target.phone,
              role: target.role,
              invitedBy: auth.user.id,
              existingUser: authData.user,
            });
      await logActivity(auth.admin, { userId, action: action === 'resend_activation_invitation' ? 'activation_invitation_resent' : 'activation_invitation_sent', details: { invitationId: result.invitation.id } });
      return NextResponse.json({ success: true });
    } catch (error) {
      return NextResponse.json({ error: error.message || 'Unable to send activation invitation.' }, { status: 502 });
    }
  }

  if (action === 'send_password_reset') {
    if (target.role !== 'customer' || target.account_status !== 'active' || target.is_active === false || target.deleted_at) {
      return NextResponse.json({ error: 'Password reset email is available only for active customer accounts.' }, { status: 409 });
    }
    const { data: authData, error: authUserError } = await auth.admin.auth.admin.getUserById(userId);
    if (authUserError || !authData?.user?.email) return NextResponse.json({ error: 'Authentication account not found.' }, { status: 404 });
    const { error } = await auth.admin.auth.resetPasswordForEmail(authData.user.email, {
      redirectTo: getAuthCallbackUrl(request, 'recovery'),
    });
    if (error) return NextResponse.json({ error: 'Unable to send password reset email.' }, { status: 502 });
    await logActivity(auth.admin, { userId, action: 'password_reset_email_sent' });
    return NextResponse.json({ success: true });
  }

  if (action === 'block' || action === 'ban' || action === 'unblock' || action === 'restore' || action === 'delete' || action === 'role_customer' || action === 'role_admin') {
    if (action === 'block') {
      if (!String(payload.reason || '').trim()) return NextResponse.json({ error: 'A blocking reason is required.' }, { status: 400 });
      await auth.admin.from('profiles').update({ account_status: 'blocked', account_status_reason: payload.reason, account_status_until: payload.expiresAt || null, updated_at: new Date().toISOString() }).eq('id', userId);
      await auth.admin.auth.admin.updateUserById(userId, { ban_duration: payload.expiresAt ? `${Math.max(1, Math.ceil((new Date(payload.expiresAt).getTime() - Date.now()) / 3600000))}h` : '24h' });
      await logActivity(auth.admin, { userId, action: 'account_blocked', reason: payload.reason, details: { expiresAt: payload.expiresAt || null } });
    } else if (action === 'ban') {
      if (!String(payload.reason || '').trim()) return NextResponse.json({ error: 'A ban reason is required.' }, { status: 400 });
      await auth.admin.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
      await auth.admin.from('profiles').update({ account_status: 'banned', ban_reason: payload.reason, admin_note: payload.notes || null, updated_at: new Date().toISOString() }).eq('id', userId);
      await logActivity(auth.admin, { userId, action: 'account_banned', reason: payload.reason, details: { notes: payload.notes || null } });
    } else if (action === 'unblock' || action === 'restore') {
      await auth.admin.auth.admin.updateUserById(userId, { ban_duration: 'none' });
      await auth.admin.from('profiles').update({ account_status: 'active', account_status_reason: null, account_status_until: null, ban_reason: null, admin_note: null, updated_at: new Date().toISOString() }).eq('id', userId);
      await logActivity(auth.admin, { userId, action: action === 'unblock' ? 'account_unblocked' : 'account_restored' });
    } else if (action === 'delete') {
      await auth.admin.from('profiles').update({ deleted_at: new Date().toISOString(), is_active: false, account_status: 'banned', updated_at: new Date().toISOString() }).eq('id', userId);
      const { error: authDeleteError } = await auth.admin.auth.admin.deleteUser(userId);
      if (authDeleteError) return NextResponse.json({ error: authDeleteError.message }, { status: 500 });
      await logActivity(auth.admin, { userId, action: 'account_deleted', reason: payload.reason || null });
    } else if (action === 'role_customer' || action === 'role_admin') {
      const role = action === 'role_admin' ? 'admin' : 'customer';
      await auth.admin.from('profiles').update({ role, updated_at: new Date().toISOString() }).eq('id', userId);
      await logActivity(auth.admin, { userId, action: 'administrator_role_changed', reason: payload.reason || null, details: { role } });
    }
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Invalid account action.' }, { status: 400 });
}
