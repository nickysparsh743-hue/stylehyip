'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import { SUPPORT_CATEGORIES } from '@/lib/support/constants';

const fieldClass = 'mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
const PLACEHOLDERS = '{{reference}}, {{subject}}, {{name}}, {{email}}, {{category}}, {{orderNumber}}, {{phone}}, {{responseTime}}, {{supportEmail}}, {{supportPhone}}';

export default function SupportEmailTemplatesManager() {
    const { push } = useToast();
    const [templates, setTemplates] = useState([]);
    const [settings, setSettings] = useState({ adminNotificationEmail: '', customerAcknowledgementEnabled: true });
    const [selectedCategory, setSelectedCategory] = useState('general');
    const [senderConfigured, setSenderConfigured] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState('customer');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch('/api/admin/support/templates', { cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load email templates.');
            setTemplates(data.templates || []);
            setSettings(data.settings || { adminNotificationEmail: '', customerAcknowledgementEnabled: true });
            setSenderConfigured(Boolean(data.senderConfigured));
        } catch (error) { push(error.message, 'error'); } finally { setLoading(false); }
    }, [push]);
    useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

    const template = templates.find((item) => item.category === selectedCategory);
    function updateTemplate(field, value) { setTemplates((current) => current.map((item) => item.category === selectedCategory ? { ...item, [field]: value } : item)); }

    async function save() {
        if (!template) return;
        setSaving(true);
        try {
            const response = await fetch('/api/admin/support/templates', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ template, settings }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to save template settings.');
            push('Email template settings saved.', 'success');
            await load();
        } catch (error) { push(error.message, 'error'); } finally { setSaving(false); }
    }

    async function reset() {
        if (!window.confirm('Restore the default template for this category? Your current edits will be replaced.')) return;
        setSaving(true);
        try {
            const response = await fetch('/api/admin/support/templates', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reset', category: selectedCategory }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to restore the default template.');
            push('Default email template restored.', 'success');
            await load();
        } catch (error) { push(error.message, 'error'); } finally { setSaving(false); }
    }

    const previewText = template ? (preview === 'admin' ? template.admin_body : template.customer_body)
        .replaceAll('{{reference}}', 'STY-260101-ABC1234567').replaceAll('{{subject}}', 'Sample customer question').replaceAll('{{name}}', 'Alex Customer').replaceAll('{{email}}', 'customer@example.com').replaceAll('{{category}}', SUPPORT_CATEGORIES.find((item) => item.value === selectedCategory)?.label || 'Other').replaceAll('{{orderNumber}}', 'ORD-12345').replaceAll('{{phone}}', '+254 700 000 000').replaceAll('{{responseTime}}', template.expected_response).replaceAll('{{supportEmail}}', 'support@example.com').replaceAll('{{supportPhone}}', '+254 700 000 000') : '';

    if (loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-center text-stone-600">Loading support templates…</div>;
    if (!template) return <div className="mx-auto max-w-7xl px-4 py-16 text-red-700">Email templates could not be loaded.</div>;

    return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <header><p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Customer support</p><h1 className="mt-2 text-3xl font-semibold text-stone-900">Support email templates</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-stone-600">Customize category-specific admin notifications and customer acknowledgements. Content is rendered as safe text. API credentials remain server-side and are never exposed here.</p></header>
        <div className={`mt-6 rounded-2xl border p-4 text-sm ${senderConfigured ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`} role="status">{senderConfigured ? 'Resend sender configuration is present.' : 'Email sending is not fully configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL in server environment before accepting customer emails.'}</div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <nav aria-label="Email template categories" className="flex gap-2 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 lg:block lg:space-y-1 lg:overflow-visible">{SUPPORT_CATEGORIES.map((item) => <button type="button" key={item.value} onClick={() => setSelectedCategory(item.value)} aria-current={item.value === selectedCategory ? 'true' : undefined} className={`shrink-0 rounded-xl px-4 py-3 text-left text-sm font-semibold transition lg:block lg:w-full ${item.value === selectedCategory ? 'bg-stone-950 text-white' : 'text-stone-600 hover:bg-stone-50'}`}>{item.label}</button>)}</nav>
            <div className="space-y-6">
                <section className="rounded-[1.5rem] border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{SUPPORT_CATEGORIES.find((item) => item.value === selectedCategory)?.label}</p><h2 className="mt-1 text-xl font-semibold text-stone-900">Email content</h2></div><button type="button" onClick={reset} disabled={saving} className="rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 disabled:opacity-50">Restore default</button></div>
                    <p className="mt-3 text-xs leading-5 text-stone-500">Supported placeholders: {PLACEHOLDERS}. Use plain text only; HTML is escaped before sending.</p>
                    <div className="mt-5 grid gap-5">
                        <label className="block text-sm font-semibold text-stone-800">Administrator email subject<input value={template.admin_subject} maxLength={180} onChange={(event) => updateTemplate('admin_subject', event.target.value)} className={fieldClass} /></label>
                        <label className="block text-sm font-semibold text-stone-800">Administrator email message<textarea value={template.admin_body} maxLength={3000} rows={4} onChange={(event) => updateTemplate('admin_body', event.target.value)} className={fieldClass} /></label>
                        <label className="flex items-center gap-3 text-sm font-semibold text-stone-800"><input type="checkbox" checked={template.admin_enabled} onChange={(event) => updateTemplate('admin_enabled', event.target.checked)} className="h-5 w-5 accent-stone-900" />Send administrator notification for this category</label>
                        <label className="block text-sm font-semibold text-stone-800">Customer acknowledgement subject<input value={template.customer_subject} maxLength={180} onChange={(event) => updateTemplate('customer_subject', event.target.value)} className={fieldClass} /></label>
                        <label className="block text-sm font-semibold text-stone-800">Customer acknowledgement message<textarea value={template.customer_body} maxLength={3000} rows={4} onChange={(event) => updateTemplate('customer_body', event.target.value)} className={fieldClass} /></label>
                        <label className="block text-sm font-semibold text-stone-800">Expected response guidance<input value={template.expected_response} maxLength={500} onChange={(event) => updateTemplate('expected_response', event.target.value)} className={fieldClass} /></label>
                        <label className="flex items-center gap-3 text-sm font-semibold text-stone-800"><input type="checkbox" checked={template.customer_enabled} onChange={(event) => updateTemplate('customer_enabled', event.target.checked)} className="h-5 w-5 accent-stone-900" />Send acknowledgement for this category</label>
                    </div>
                </section>
                <section className="rounded-[1.5rem] border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
                    <h2 className="text-xl font-semibold text-stone-900">Delivery configuration</h2>
                    <p className="mt-2 text-sm leading-6 text-stone-600">Set a notification recipient and customer acknowledgement default. The sender address comes only from server environment configuration.</p>
                    <label className="mt-5 block text-sm font-semibold text-stone-800">Administrator notification email<input type="email" maxLength={254} value={settings.adminNotificationEmail} onChange={(event) => setSettings({ ...settings, adminNotificationEmail: event.target.value })} className={fieldClass} placeholder="Falls back to CONTACT_ADMIN_EMAIL or support email" /></label>
                    <label className="mt-4 flex items-start gap-3 text-sm font-semibold text-stone-800"><input type="checkbox" checked={settings.customerAcknowledgementEnabled} onChange={(event) => setSettings({ ...settings, customerAcknowledgementEnabled: event.target.checked })} className="mt-0.5 h-5 w-5 accent-stone-900" /><span>Enable customer acknowledgement emails by default</span></label>
                </section>
                <section className="rounded-[1.5rem] border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-stone-900">Preview</h2><p className="mt-1 text-sm text-stone-500">Preview text with sample values before saving.</p></div><div className="flex gap-2"><button type="button" onClick={() => setPreview('customer')} aria-pressed={preview === 'customer'} className={`rounded-full px-4 py-2 text-xs font-semibold ${preview === 'customer' ? 'bg-stone-950 text-white' : 'border border-stone-300 text-stone-600'}`}>Customer</button><button type="button" onClick={() => setPreview('admin')} aria-pressed={preview === 'admin'} className={`rounded-full px-4 py-2 text-xs font-semibold ${preview === 'admin' ? 'bg-stone-950 text-white' : 'border border-stone-300 text-stone-600'}`}>Admin</button></div></div>
                    <div className="mt-4 rounded-xl bg-stone-50 p-5"><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Step Into Style · {preview === 'admin' ? 'Administrator notification' : 'Customer acknowledgement'}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-stone-700">{previewText}</p>{preview === 'admin' ? <div className="mt-4 border-t border-stone-200 pt-4 text-xs text-stone-500">Customer details, submitted date, and admin dashboard link are automatically included.</div> : <div className="mt-4 border-t border-stone-200 pt-4 text-xs text-stone-500">Reference, category, response guidance, and support contacts are automatically included.</div>}</div>
                </section>
                <div className="flex justify-end"><button type="button" onClick={save} disabled={saving} className="rounded-full bg-stone-950 px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save template settings'}</button></div>
            </div>
        </div>
    </div>;
}
