import { getAuthCallbackUrl } from '@/lib/auth/password-flow';
import { normalizeEmail } from '@/lib/services/customer-admin.service';

export async function listAuthUsers(admin) {
    const perPage = 1000;
    const allUsers = [];
    for (let page = 1; page <= 100; page += 1) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        const users = data?.users || [];
        allUsers.push(...users);
        if (users.length < perPage) return allUsers;
    }
    throw new Error('Unable to list all authentication accounts safely.');
}

export async function findAuthUserByEmail(admin, email) {
    const normalizedEmail = normalizeEmail(email);
    const users = await listAuthUsers(admin);
    return users.find((user) => normalizeEmail(user.email) === normalizedEmail) || null;
}

export async function sendActivationEmail(admin, request, invitation, existingUser = null) {
    const redirectTo = getAuthCallbackUrl(request, 'activation', invitation.id);
    if (existingUser) {
        const { error: metadataError } = await admin.auth.admin.updateUserById(existingUser.id, {
            user_metadata: { ...(existingUser.user_metadata || {}), activation_invitation_id: invitation.id },
        });
        if (metadataError) throw metadataError;
        const { error } = await admin.auth.resetPasswordForEmail(normalizeEmail(invitation.email), { redirectTo });
        if (error) throw error;
        return existingUser;
    }

    const { data, error } = await admin.auth.admin.inviteUserByEmail(normalizeEmail(invitation.email), {
        redirectTo,
        data: { full_name: invitation.full_name, phone: invitation.phone, activation_invitation_id: invitation.id },
    });
    if (error) throw error;
    return data?.user || null;
}

export async function createActivationInvitation(admin, request, { email, fullName, phone, role = 'customer', invitedBy, existingUser = null }) {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: invitation, error: insertError } = await admin.from('customer_invitations')
        .insert({
            email: normalizeEmail(email),
            full_name: fullName,
            phone: phone || null,
            role: role === 'admin' ? 'admin' : 'customer',
            status: 'pending',
            invited_by: invitedBy,
            expires_at: expiresAt,
        })
        .select('*')
        .single();
    if (insertError) throw insertError;

    try {
        const user = await sendActivationEmail(admin, request, invitation, existingUser);
        if (invitation.role === 'admin' && user?.id) {
            const { error: roleError } = await admin.from('profiles').update({ role: 'admin', updated_at: new Date().toISOString() }).eq('id', user.id);
            if (roleError) throw roleError;
        }
        return { invitation, user };
    } catch (error) {
        await admin.from('customer_invitations').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', invitation.id);
        throw error;
    }
}

export async function resendActivationInvitation(admin, request, invitation) {
    const { error: cancelError } = await admin.from('customer_invitations')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', invitation.id)
        .eq('status', 'pending');
    if (cancelError) throw cancelError;

    const existingUser = await findAuthUserByEmail(admin, invitation.email);
    if (!existingUser) {
        await admin.from('customer_invitations').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', invitation.id);
        throw new Error('The account no longer exists. Submit a new account request.');
    }

    try {
        return await createActivationInvitation(admin, request, {
            email: invitation.email,
            fullName: invitation.full_name,
            phone: invitation.phone,
            role: invitation.role,
            invitedBy: invitation.invited_by,
            existingUser,
        });
    } catch (error) {
        throw error;
    }
}
