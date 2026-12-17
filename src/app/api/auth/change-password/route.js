import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isStrongPassword } from '@/lib/auth/password';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request) {
    let payload;
    try {
        payload = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }

    const currentPassword = typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
    const password = typeof payload.password === 'string' ? payload.password : '';
    const confirmation = typeof payload.confirmation === 'string' ? payload.confirmation : '';
    if (!currentPassword) return NextResponse.json({ error: 'Enter your current password.' }, { status: 400 });
    if (currentPassword.length > 256) return NextResponse.json({ error: 'The current password is invalid.' }, { status: 400 });
    if (!isStrongPassword(password)) return NextResponse.json({ error: 'Use 12–128 characters with uppercase and lowercase letters and a number.' }, { status: 400 });
    if (password !== confirmation) return NextResponse.json({ error: 'The passwords do not match.' }, { status: 400 });

    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user?.email) return NextResponse.json({ error: 'Sign in to change your password.' }, { status: 401 });

    const { data: profile, error: profileError } = await supabase.from('profiles')
        .select('account_status,is_active,deleted_at')
        .eq('id', user.id)
        .maybeSingle();
    if (profileError || !profile || profile.deleted_at || !profile.is_active || profile.account_status !== 'active') {
        return NextResponse.json({ error: 'This account is not active.' }, { status: 403 });
    }

    const verificationClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: verifyError } = await verificationClient.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (verifyError) return NextResponse.json({ error: 'Your current password is incorrect.' }, { status: 400 });

    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) return NextResponse.json({ error: 'Unable to change your password. Please try again.' }, { status: 400 });
    return NextResponse.json({ success: true });
}
