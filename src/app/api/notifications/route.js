import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(request) {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const url = new URL(request.url);
    const filter = url.searchParams.get('filter') || 'all';
    const type = url.searchParams.get('type') || '';
    const search = (url.searchParams.get('search') || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100).toLowerCase();
    const requestedLimit = Number(url.searchParams.get('limit') || 20);
    const requestedOffset = Number(url.searchParams.get('offset') || 0);
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 100) : 20;
    const offset = Number.isFinite(requestedOffset) ? Math.max(Math.trunc(requestedOffset), 0) : 0;
    const admin = createSupabaseAdminClient();
    const activeExpiryFilter = `expires_at.is.null,expires_at.gt.${new Date().toISOString()}`;

    let query = admin
        .from('notifications')
        .select('*', { count: 'exact' })
        .eq('user_id', user.id)
        .or(activeExpiryFilter)
        .order('created_at', { ascending: false });

    if (filter === 'unread') query = query.eq('is_read', false);
    if (filter === 'read') query = query.eq('is_read', true);
    if (type) query = query.eq('type', type);
    if (search) query = query.or(`title.ilike.%${search}%,body.ilike.%${search}%`);

    const { data, count, error } = await query.range(offset, offset + limit - 1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const [{ count: unreadCount, error: unreadError }, { count: totalCount, error: totalError }] = await Promise.all([
        admin.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('is_read', false).or(activeExpiryFilter),
        admin.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).or(activeExpiryFilter),
    ]);
    if (unreadError || totalError) {
        console.error('Unable to count notifications for the authenticated user.', unreadError || totalError);
        return NextResponse.json({ error: 'Unable to load notification counts.' }, { status: 500 });
    }

    return NextResponse.json({ notifications: data || [], count: count || 0, unreadCount: unreadCount || 0, totalCount: totalCount || 0 });
}

export async function PATCH(request) {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = await request.json().catch(() => ({}));
    const action = String(payload.action || 'read');
    const admin = createSupabaseAdminClient();

    if (action === 'read') {
        const id = String(payload.id || '');
        if (!id) return NextResponse.json({ error: 'Notification ID is required.' }, { status: 400 });
        const { error } = await admin.from('notifications').update({ is_read: true }).eq('id', id).eq('user_id', user.id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'read_all') {
        const { error } = await admin.from('notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'delete') {
        const id = String(payload.id || '');
        if (!id) return NextResponse.json({ error: 'Notification ID is required.' }, { status: 400 });
        const { error } = await admin.from('notifications').delete().eq('id', id).eq('user_id', user.id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'clear_read') {
        const { error } = await admin.from('notifications').delete().eq('user_id', user.id).eq('is_read', true);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid notification action.' }, { status: 400 });
}
