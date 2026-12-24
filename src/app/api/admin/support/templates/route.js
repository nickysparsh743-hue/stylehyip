import { NextResponse } from 'next/server';
import { requireAdmin, validateEmail, normalizeEmail } from '@/lib/services/customer-admin.service';
import { cleanText } from '@/lib/services/support.service';
import { SUPPORT_CATEGORIES } from '@/lib/support/constants';
import { DEFAULT_SUPPORT_EMAIL_TEMPLATES } from '@/lib/support/default-email-templates';

const categoryValues = new Set(SUPPORT_CATEGORIES.map(({ value }) => value));
const textFields = ['admin_subject', 'admin_body', 'customer_subject', 'customer_body', 'expected_response'];

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const [{ data: templates, error }, { data: settings, error: settingsError }] = await Promise.all([
        auth.admin.from('support_email_templates').select('*').order('category'),
        auth.admin.from('support_email_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    if (error || settingsError) return NextResponse.json({ error: 'Unable to load support email settings.' }, { status: 500 });
    const byCategory = new Map((templates || []).map((template) => [template.category, template]));
    return NextResponse.json({
        templates: DEFAULT_SUPPORT_EMAIL_TEMPLATES.map((defaults) => ({ ...defaults, ...(byCategory.get(defaults.category) || {}) })),
        settings: {
            adminNotificationEmail: settings?.admin_notification_email || process.env.CONTACT_ADMIN_EMAIL || '',
            customerAcknowledgementEnabled: settings?.customer_acknowledgement_enabled !== false,
        },
        senderConfigured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL),
    });
}

export async function PUT(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    let payload;
    try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Submit valid email-template settings.' }, { status: 400 }); }

    if (payload.action === 'reset') {
        const category = cleanText(payload.category, 40);
        const defaults = DEFAULT_SUPPORT_EMAIL_TEMPLATES.find((item) => item.category === category);
        if (!defaults) return NextResponse.json({ error: 'Choose a valid enquiry category.' }, { status: 400 });
        const { error } = await auth.admin.from('support_email_templates').upsert({ ...defaults, updated_by: auth.user.id, updated_at: new Date().toISOString() }, { onConflict: 'category' });
        if (error) return NextResponse.json({ error: 'Unable to restore the default email template.' }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    const template = payload.template;
    const category = cleanText(template?.category, 40);
    if (!categoryValues.has(category)) return NextResponse.json({ error: 'Choose a valid enquiry category.' }, { status: 400 });
    const cleaned = { category, updated_by: auth.user.id, updated_at: new Date().toISOString() };
    for (const field of textFields) {
        const maximum = field.endsWith('subject') ? 180 : field === 'expected_response' ? 500 : 3000;
        cleaned[field] = cleanText(template[field], maximum);
        if (!cleaned[field]) return NextResponse.json({ error: `${field.replaceAll('_', ' ')} cannot be empty.` }, { status: 400 });
    }
    for (const field of ['admin_enabled', 'customer_enabled']) {
        if (typeof template[field] !== 'boolean') return NextResponse.json({ error: `A valid ${field.replaceAll('_', ' ')} value is required.` }, { status: 400 });
        cleaned[field] = template[field];
    }
    const settings = payload.settings || {};
    const adminEmail = normalizeEmail(settings.adminNotificationEmail);
    if (adminEmail && !validateEmail(adminEmail)) return NextResponse.json({ error: 'Enter a valid administrator notification email.' }, { status: 400 });
    if (typeof settings.customerAcknowledgementEnabled !== 'boolean') return NextResponse.json({ error: 'Choose whether customer acknowledgements are enabled.' }, { status: 400 });

    const [{ error: templateError }, { error: settingsError }] = await Promise.all([
        auth.admin.from('support_email_templates').upsert(cleaned, { onConflict: 'category' }),
        auth.admin.from('support_email_settings').upsert({
            id: 1,
            admin_notification_email: adminEmail || null,
            customer_acknowledgement_enabled: settings.customerAcknowledgementEnabled,
            updated_by: auth.user.id,
            updated_at: new Date().toISOString(),
        }, { onConflict: 'id' }),
    ]);
    if (templateError || settingsError) return NextResponse.json({ error: 'Unable to save all email settings. Please reload to verify what was saved.' }, { status: 500 });
    return NextResponse.json({ success: true });
}
