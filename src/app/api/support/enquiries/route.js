import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { checkAndRecordSupportSubmission, newEnquiryReference, validateEnquiry, deliverEnquiryEmails, cleanText } from '@/lib/services/support.service';

export const runtime = 'nodejs';

function isEmailWorkflowComplete(enquiry) {
    return Boolean(enquiry && ['sent', 'disabled'].includes(enquiry.admin_email_status) && ['sent', 'disabled'].includes(enquiry.customer_email_status));
}

async function findByIdempotencyKey(admin, key) {
    const { data, error } = await admin.from('support_enquiries').select('*').eq('idempotency_key', key).maybeSingle();
    if (error) throw new Error('Unable to check your existing enquiry.');
    return data;
}

export async function POST(request) {
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 14_000) return NextResponse.json({ error: 'The enquiry is too large. Please shorten your message and try again.' }, { status: 413 });

    let payload;
    try {
        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).byteLength > 14_000) return NextResponse.json({ error: 'The enquiry is too large. Please shorten your message and try again.' }, { status: 413 });
        payload = JSON.parse(rawBody);
    } catch { return NextResponse.json({ error: 'Submit a valid enquiry form.' }, { status: 400 }); }
    if (String(payload?.website || '').trim()) return NextResponse.json({ error: 'Unable to accept this submission.' }, { status: 400 });

    const { enquiry, errors } = validateEnquiry(payload);
    if (Object.keys(errors).length) return NextResponse.json({ error: 'Review the highlighted fields and try again.', fields: errors }, { status: 400 });

    const admin = createSupabaseAdminClient();
    let sourceIpHash;
    try {
        const rate = await checkAndRecordSupportSubmission(request);
        sourceIpHash = rate.sourceIpHash;
        if (rate.limited) return NextResponse.json({ error: 'Too many enquiries have been sent from this connection. Please try again in 15 minutes.' }, { status: 429 });
    } catch (error) {
        console.error('Support rate-limit check failed.');
        return NextResponse.json({ error: 'Support is temporarily unavailable. Please try again shortly.' }, { status: 503 });
    }

    let stored;
    let created = false;
    try {
        stored = await findByIdempotencyKey(admin, enquiry.idempotency_key);
        if (!stored) {
            const processingAt = new Date().toISOString();
            const { data, error } = await admin.from('support_enquiries').insert({
                ...enquiry,
                reference_number: newEnquiryReference(),
                source_ip_hash: sourceIpHash,
                email_processing_started_at: processingAt,
            }).select('*').single();
            if (error && error.code !== '23505') throw error;
            stored = data || await findByIdempotencyKey(admin, enquiry.idempotency_key);
            created = Boolean(data);
        }
    } catch (error) {
        console.error('Support enquiry storage failed.');
        return NextResponse.json({ error: 'We could not save your enquiry. Your information remains in this form; please try again.' }, { status: 503 });
    }

    if (!stored) return NextResponse.json({ error: 'We could not confirm your enquiry was saved. Please try again.' }, { status: 503 });
    if (isEmailWorkflowComplete(stored)) return NextResponse.json({ success: true, referenceNumber: stored.reference_number, customerEmailStatus: stored.customer_email_status });

    if (!created) {
        const claimTime = new Date().toISOString();
        const reclaimBefore = new Date(Date.now() - 5 * 60_000).toISOString();
        const { data: claimed, error: claimError } = await admin.from('support_enquiries')
            .update({ email_processing_started_at: claimTime, updated_at: claimTime })
            .eq('id', stored.id)
            .or(`email_processing_started_at.is.null,email_processing_started_at.lt.${reclaimBefore}`)
            .select('*')
            .maybeSingle();
        if (claimError) return NextResponse.json({ error: 'Your enquiry was saved, but email processing is still pending. Please retry shortly.', referenceNumber: stored.reference_number }, { status: 503 });
        if (!claimed) return NextResponse.json({ error: 'Your enquiry is already being processed. Please wait a moment before retrying.', referenceNumber: stored.reference_number }, { status: 409 });
        stored = claimed;
    }

    try {
        await deliverEnquiryEmails(admin, stored);
        const { data: completed, error: completionError } = await admin.from('support_enquiries')
            .update({ email_error: null, email_processing_started_at: null, updated_at: new Date().toISOString() })
            .eq('id', stored.id)
            .select('admin_email_status,customer_email_status')
            .single();
        if (completionError || !isEmailWorkflowComplete(completed)) throw new Error('Email processing could not be confirmed.');
        return NextResponse.json({ success: true, referenceNumber: stored.reference_number, customerEmailStatus: completed.customer_email_status });
    } catch (error) {
        const { data: current } = await admin.from('support_enquiries').select('admin_email_status,customer_email_status').eq('id', stored.id).maybeSingle();
        await admin.from('support_enquiries').update({
            admin_email_status: current?.admin_email_status === 'sent' || current?.admin_email_status === 'disabled' ? current.admin_email_status : 'failed',
            customer_email_status: current?.customer_email_status === 'sent' || current?.customer_email_status === 'disabled' ? current.customer_email_status : 'failed',
            email_error: cleanText(error.message, 300),
            email_processing_started_at: null,
            updated_at: new Date().toISOString(),
        }).eq('id', stored.id);
        console.error('Support email processing failed for enquiry:', stored.reference_number);
        return NextResponse.json({
            error: 'Your enquiry was saved, but we could not complete the required email processing. Keep your reference and retry to finish delivery.',
            referenceNumber: stored.reference_number,
        }, { status: 502 });
    }
}
