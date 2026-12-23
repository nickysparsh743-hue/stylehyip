import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function requireAdmin() {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return { error: 'Unauthorized', status: 401 };

    const { data: profile, error: profileError } = await supabase.from('profiles').select('id,role,account_status,is_active,deleted_at').eq('id', user.id).maybeSingle();
    if (profileError) return { error: 'Unable to verify administrator access.', status: 503 };
    if (profile?.role?.trim()?.toLowerCase() !== 'admin') return { error: 'Forbidden', status: 403 };
    if (profile.account_status !== 'active' || profile.is_active === false || profile.deleted_at) return { error: 'Administrator account is restricted', status: 403 };
    try {
        return { supabase, admin: createSupabaseAdminClient(), user, profile };
    } catch (clientError) {
        console.error('Admin Supabase client configuration error:', clientError.message);
        return { error: 'Administrator data access is unavailable because server configuration is invalid.', status: 503 };
    }
}

export async function logActivity(admin, { userId = null, action, reason = null, details = {} }) {
    const { error } = await admin
        .from('account_activity_logs')
        .insert({ user_id: userId, admin_id: admin.id, action, reason, details });
    if (error) throw error;
}

export function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
}

export function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}
