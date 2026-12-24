import 'server-only';

import { createHash, randomUUID } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { categoryLabel } from '@/lib/support/constants';
import { absoluteUrl, getSiteOrigin } from '@/lib/seo';
import { postResendEmail } from '@/lib/support/resend-request';

export { cleanText, validateEnquiry } from '@/lib/support/validation';

function hashClientAddress(request) {
    const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const address = request.headers.get('x-real-ip')?.trim() || forwarded || 'unknown';
    const pepper = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.RESEND_API_KEY || 'support-rate-limit';
    return createHash('sha256').update(`${pepper}:${address}`).digest('hex');
}

export async function checkAndRecordSupportSubmission(request) {
    const admin = createSupabaseAdminClient();
    const sourceIpHash = hashClientAddress(request);
    const { data: accepted, error } = await admin.rpc('register_support_submission', { p_source_ip_hash: sourceIpHash });
    if (error) throw new Error('Unable to verify the support submission limit.');
    return { limited: accepted !== true, sourceIpHash };
}

export function newEnquiryReference() {
    const suffix = randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
    const date = new Date().toISOString().slice(2, 10).replaceAll('-', '');
    return `STY-${date}-${suffix}`;
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function renderTemplateText(template, variables) {
    return String(template || '').replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_, key) => String(variables[key] || ''));
}

function emailFrame(title, content) {
    return `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:Arial,sans-serif;color:#1c1917"><div style="max-width:640px;margin:32px auto;padding:32px;background:#fff;border:1px solid #e7e5e4;border-radius:16px"><p style="margin:0 0 8px;color:#a77a20;font-weight:bold;letter-spacing:2px;text-transform:uppercase">Step Into Style</p><h1 style="margin:0 0 24px;font-size:22px">${escapeHtml(title)}</h1>${content}<p style="margin:28px 0 0;color:#78716c;font-size:13px">Step Into Style customer support</p></div></body></html>`;
}

function paragraphs(text) {
    return String(text || '').split(/\n+/).filter(Boolean).map((line) => `<p style="line-height:1.65">${line}</p>`).join('');
}

async function sendEmail(message) {
    return postResendEmail({ ...message, apiKey: process.env.RESEND_API_KEY, from: process.env.RESEND_FROM_EMAIL });
}

export async function sendSupportReply({ to, reference, subject, body, replyTo }) {
    const safeBody = escapeHtml(body);
    const html = emailFrame(`Update for ${escapeHtml(reference)}`, `<p style="line-height:1.65">Hello,</p>${paragraphs(safeBody)}<p style="line-height:1.65">If you need to follow up, reply to this email and include reference ${escapeHtml(reference)}.</p>`);
    return sendEmail({ to, subject: `[${reference}] ${subject}`, html, replyTo });
}

async function getEmailConfig(admin) {
    const [{ data: templates, error: templatesError }, { data: emailSettings, error: settingsError }, siteSettings] = await Promise.all([
        admin.from('support_email_templates').select('*'),
        admin.from('support_email_settings').select('*').eq('id', 1).maybeSingle(),
        getPublicSiteSettings(),
    ]);
    if (templatesError || settingsError) throw new Error('Unable to load support email configuration.');
    const byCategory = Object.fromEntries((templates || []).map((item) => [item.category, item]));
    const recipient = emailSettings?.admin_notification_email || process.env.CONTACT_ADMIN_EMAIL || siteSettings.contact.supportEmail || siteSettings.contact.businessEmail;
    if (!recipient) throw new Error('Configure an administrator notification email before accepting enquiries.');
    return { byCategory, recipient, acknowledgementEnabled: emailSettings?.customer_acknowledgement_enabled !== false, siteSettings };
}

export async function deliverEnquiryEmails(admin, enquiry) {
    const { byCategory, recipient, acknowledgementEnabled, siteSettings } = await getEmailConfig(admin);
    const template = byCategory[enquiry.category];
    if (!template) throw new Error(`No email template is configured for ${categoryLabel(enquiry.category)}.`);
    const shouldSendAdmin = template.admin_enabled !== false;
    const shouldSendCustomer = acknowledgementEnabled && template.customer_enabled !== false;
    if (!shouldSendAdmin && !shouldSendCustomer) {
        const { error } = await admin.from('support_enquiries').update({ admin_email_status: 'disabled', customer_email_status: 'disabled', updated_at: new Date().toISOString() }).eq('id', enquiry.id);
        if (error) throw new Error('Disabled email settings could not be recorded.');
        return { adminEmailId: null, customerEmailId: null, adminStatus: 'disabled', customerStatus: 'disabled' };
    }

    const origin = getSiteOrigin(siteSettings);
    const managementUrl = absoluteUrl(`/admin/support/enquiries?id=${encodeURIComponent(enquiry.id)}`, origin);
    const variables = {
        reference: enquiry.reference_number,
        subject: escapeHtml(enquiry.subject),
        name: escapeHtml(enquiry.full_name),
        email: escapeHtml(enquiry.email),
        category: escapeHtml(categoryLabel(enquiry.category)),
        orderNumber: escapeHtml(enquiry.order_number || 'Not provided'),
        phone: escapeHtml(enquiry.phone || 'Not provided'),
        responseTime: escapeHtml(template.expected_response || 'Our team will respond as soon as possible.'),
        supportEmail: escapeHtml(siteSettings.contact.supportEmail || siteSettings.contact.businessEmail || ''),
        supportPhone: escapeHtml(siteSettings.contact.businessPhone || ''),
    };
    let adminEmailId = null;
    let customerEmailId = null;

    if (shouldSendAdmin && enquiry.admin_email_status !== 'sent') {
        const body = renderTemplateText(template.admin_body, variables);
        const html = emailFrame(`New ${categoryLabel(enquiry.category).toLowerCase()}`, `${paragraphs(body)}<hr style="border:0;border-top:1px solid #e7e5e4;margin:24px 0"><p><strong>Reference:</strong> ${variables.reference}</p><p><strong>Category:</strong> ${variables.category}</p><p><strong>Customer:</strong> ${variables.name}</p><p><strong>Email:</strong> ${variables.email}</p><p><strong>Phone:</strong> ${variables.phone}</p><p><strong>Order:</strong> ${variables.orderNumber}</p><p><strong>Subject:</strong> ${variables.subject}</p><p><strong>Message:</strong></p>${paragraphs(escapeHtml(enquiry.message))}<p><strong>Submitted:</strong> ${escapeHtml(new Date(enquiry.created_at).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' }))}</p><p><a href="${escapeHtml(managementUrl)}" style="display:inline-block;padding:12px 18px;border-radius:999px;background:#1c1917;color:#fff;text-decoration:none">View enquiry</a></p>`);
        const subject = renderTemplateText(template.admin_subject, variables).slice(0, 180);
        adminEmailId = await sendEmail({ to: recipient, subject, html, replyTo: enquiry.email });
        const { error } = await admin.from('support_enquiries').update({ admin_email_status: 'sent', admin_email_id: adminEmailId, updated_at: new Date().toISOString() }).eq('id', enquiry.id);
        if (error) throw new Error('Administrator email was sent but its delivery status could not be saved.');
    } else if (!shouldSendAdmin) {
        await admin.from('support_enquiries').update({ admin_email_status: 'disabled' }).eq('id', enquiry.id);
    }

    if (shouldSendCustomer && enquiry.customer_email_status !== 'sent') {
        const body = renderTemplateText(template.customer_body, variables);
        const html = emailFrame('We have received your message', `${paragraphs(body)}<div style="margin:24px 0;padding:16px;background:#fafaf9;border-radius:12px"><p><strong>Reference:</strong> ${variables.reference}</p><p><strong>Enquiry category:</strong> ${variables.category}</p><p><strong>Expected response:</strong> ${variables.responseTime}</p></div><p>For follow-up, reply to this email or contact us at <a href="mailto:${variables.supportEmail}">${variables.supportEmail}</a>${variables.supportPhone ? ` or ${variables.supportPhone}` : ''}.</p>`);
        const subject = renderTemplateText(template.customer_subject, variables).slice(0, 180);
        customerEmailId = await sendEmail({ to: enquiry.email, subject, html, replyTo: siteSettings.contact.supportEmail || siteSettings.contact.businessEmail });
        const { error } = await admin.from('support_enquiries').update({ customer_email_status: 'sent', customer_email_id: customerEmailId, updated_at: new Date().toISOString() }).eq('id', enquiry.id);
        if (error) throw new Error('Customer acknowledgement was sent but its delivery status could not be saved.');
    } else if (!shouldSendCustomer) {
        await admin.from('support_enquiries').update({ customer_email_status: 'disabled' }).eq('id', enquiry.id);
    }

    return {
        adminEmailId,
        customerEmailId,
        adminStatus: shouldSendAdmin ? 'sent' : 'disabled',
        customerStatus: shouldSendCustomer ? 'sent' : 'disabled',
    };
}

export async function getPublicSupportFaqs() {
    const supabase = await import('@/lib/supabase/server').then(({ createSupabaseServerClient }) => createSupabaseServerClient());
    const { data, error } = await supabase.from('support_faq_entries')
        .select('id,category,question,answer,related_questions,sort_order')
        .eq('is_active', true)
        .order('category')
        .order('sort_order');
    if (error) throw new Error('Unable to load support answers.');
    return data || [];
}
