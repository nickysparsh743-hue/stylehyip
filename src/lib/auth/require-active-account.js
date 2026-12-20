import 'server-only';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function requireActiveAccount(nextPath) {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);

    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('account_status,account_status_until,is_active,deleted_at')
        .eq('id', user.id)
        .maybeSingle();
    if (profileError) throw new Error('Unable to verify the account status.');

    const status = profile?.account_status;
    const expiredBlock = status === 'blocked'
        && profile?.account_status_until
        && new Date(profile.account_status_until).getTime() <= Date.now();
    const restricted = !profile || profile.deleted_at || profile.is_active === false
        || (!expiredBlock && ['blocked', 'banned', 'pending_verification'].includes(status));
    if (restricted) redirect('/auth/login?restricted=1');

    return user;
}
