import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/services/customer-admin.service';
import { cleanText, sendSupportReply } from '@/lib/services/support.service';
import { ENQUIRY_STATUSES } from '@/lib/support/constants';

const validStatuses = new Set(ENQUIRY_STATUSES.map(({ value }) => value));

export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const url = new URL(request.url);
    const id = url.searchParams.get('id');

    if (id) {
        const [{ data: enquiry, error }, { data: messages, error: messagesError }] = await Promise.all([
            auth.admin.from('support_enquiries').select('*').eq('id', id).maybeSingle(),
            auth.admin.from('support_enquiry_messages').select('*').eq('enquiry_id', id).order('created_at'),
        ]);
        if (error || messagesError) return NextResponse.json({ error: 'Unable to load enquiry details.' }, { status: 500 });
        if (!enquiry) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
        return NextResponse.json({ enquiry, messages: messages || [] });
    }

    const status = url.searchParams.get('status') || '';
    const category = url.searchParams.get('category') || '';
    const search = cleanText(url.searchParams.get('search'), 120).toLowerCase().replace(/[^\p{L}\p{N}@.\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
    const page = Math.max(1, Math.min(10_000, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));
    const pageSize = 50;
    const offset = (page - 1) * pageSize;
    let query = auth.admin.from('support_enquiries').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(offset, offset + pageSize - 1);
    if (status && validStatuses.has(status)) query = query.eq('status', status);
    if (category) query = query.eq('category', category);
    if (search) query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,reference_number.ilike.%${search}%,subject.ilike.%${search}%`);
    const [{ data: enquiries, count, error }, { data: allStats, error: statsError }, { data: admins, error: adminsError }] = await Promise.all([
        query,
        auth.admin.from('support_enquiries').select('category,status'),
        auth.admin.from('profiles').select('id,full_name').eq('role', 'admin').eq('account_status', 'active').eq('is_active', true).is('deleted_at', null).order('full_name'),
    ]);
    if (error || statsError || adminsError) return NextResponse.json({ error: 'Unable to load support enquiries.' }, { status: 500 });
    const stats = {
        total: (allStats || []).length,
        new: (allStats || []).filter((item) => item.status === 'new').length,
        pending: (allStats || []).filter((item) => ['new', 'open', 'in_progress', 'awaiting_customer_response'].includes(item.status)).length,
        resolved: (allStats || []).filter((item) => item.status === 'resolved').length,
        byCategory: Object.fromEntries((allStats || []).reduce((counts, item) => counts.set(item.category, (counts.get(item.category) || 0) + 1), new Map())),
    };
    return NextResponse.json({ enquiries: enquiries || [], count: count || 0, page, pageSize, hasMore: offset + (enquiries || []).length < (count || 0), stats, admins: admins || [] });
}

export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    let payload;
    try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Submit a valid update.' }, { status: 400 }); }
    const id = cleanText(payload.id, 64);
    const action = cleanText(payload.action, 20);
    if (!id) return NextResponse.json({ error: 'An enquiry ID is required.' }, { status: 400 });
    const { data: enquiry, error: enquiryError } = await auth.admin.from('support_enquiries').select('*').eq('id', id).maybeSingle();
    if (enquiryError) return NextResponse.json({ error: 'Unable to load the selected enquiry.' }, { status: 500 });
    if (!enquiry) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });

    if (action === 'status') {
        const status = cleanText(payload.status, 40);
        if (!validStatuses.has(status)) return NextResponse.json({ error: 'Choose a valid enquiry status.' }, { status: 400 });
        const { error } = await auth.admin.from('support_enquiries').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) return NextResponse.json({ error: 'Unable to update enquiry status.' }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'assign') {
        const assignee = payload.assignedTo ? cleanText(payload.assignedTo, 64) : null;
        if (assignee) {
            const { data: profile, error } = await auth.admin.from('profiles').select('id').eq('id', assignee).eq('role', 'admin').eq('account_status', 'active').eq('is_active', true).is('deleted_at', null).maybeSingle();
            if (error || !profile) return NextResponse.json({ error: 'Choose an active administrator.' }, { status: 400 });
        }
        const { error } = await auth.admin.from('support_enquiries').update({ assigned_to: assignee, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) return NextResponse.json({ error: 'Unable to assign this enquiry.' }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'note') {
        const body = cleanText(payload.body, 5000);
        if (body.length < 2) return NextResponse.json({ error: 'Enter an internal note.' }, { status: 400 });
        const { error } = await auth.admin.from('support_enquiry_messages').insert({ enquiry_id: id, admin_id: auth.user.id, visibility: 'internal', body });
        if (error) return NextResponse.json({ error: 'Unable to save the internal note.' }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'reply') {
        const body = cleanText(payload.body, 5000);
        if (body.length < 2) return NextResponse.json({ error: 'Enter a reply to send.' }, { status: 400 });
        let providerEmailId = null;
        try {
            providerEmailId = await sendSupportReply({
                to: enquiry.email,
                reference: enquiry.reference_number,
                subject: enquiry.subject,
                body,
                replyTo: process.env.CONTACT_ADMIN_EMAIL || undefined,
            });
        } catch (error) {
            await auth.admin.from('support_enquiry_messages').insert({ enquiry_id: id, admin_id: auth.user.id, visibility: 'customer', body, email_status: 'failed' });
            console.error('Support reply delivery failed for enquiry:', enquiry.reference_number);
            return NextResponse.json({ error: 'The reply could not be delivered. It is recorded as failed; verify email configuration and retry.' }, { status: 502 });
        }
        const { error } = await auth.admin.from('support_enquiry_messages').insert({ enquiry_id: id, admin_id: auth.user.id, visibility: 'customer', body, email_status: 'sent', provider_email_id: providerEmailId });
        if (error) return NextResponse.json({ error: 'The reply was sent, but its delivery record could not be saved. Check email delivery status before retrying.' }, { status: 503 });
        return NextResponse.json({ success: true, providerEmailId });
    }

    return NextResponse.json({ error: 'Choose a valid enquiry action.' }, { status: 400 });
}
