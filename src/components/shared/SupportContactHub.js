'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { FAQ_CATEGORIES, SUPPORT_CATEGORIES } from '@/lib/support/constants';

const fieldClass = 'mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
const sectionLinks = [
    { href: '#contact-us', label: 'Contact us', number: '01' },
    { href: '#shipping-delivery', label: 'Shipping & delivery', number: '02' },
    { href: '#help-center', label: 'Help center', number: '03' },
];

function shippingValue(value, fallback = 'Details are being confirmed. Please contact support for current information.') {
    return String(value || '').trim() || fallback;
}

function formatWhatsAppNumber(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.length >= 8 ? digits : '';
}

function createIdempotencyKey() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
        const random = Math.floor(Math.random() * 16);
        return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
    });
}

export default function SupportContactHub({ settings, faqs }) {
    const [form, setForm] = useState({ fullName: '', email: '', phone: '', category: 'general', orderNumber: '', subject: '', message: '', website: '' });
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});
    const [query, setQuery] = useState('');
    const [faqCategory, setFaqCategory] = useState('all');
    const [openFaq, setOpenFaq] = useState('');
    const idempotencyKey = useRef('');

    const contact = settings.contact || {};
    const shipping = settings.shipping || {};
    const supportEmail = contact.supportEmail || contact.businessEmail;
    const whatsapp = formatWhatsAppNumber(contact.whatsappNumber || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);
    const whatsAppMessage = `Hello Step Into Style, I need help${form.category !== 'general' ? ` with ${SUPPORT_CATEGORIES.find((item) => item.value === form.category)?.label}` : ''}${form.orderNumber ? ` for order ${form.orderNumber}` : ''}.`;
    const whatsAppHref = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(whatsAppMessage)}` : '';

    const filteredFaqs = useMemo(() => {
        const normalized = query.trim().toLowerCase();
        return (faqs || []).filter((faq) => (faqCategory === 'all' || faq.category === faqCategory)
            && (!normalized || `${faq.question} ${faq.answer}`.toLowerCase().includes(normalized)));
    }, [faqs, query, faqCategory]);

    function updateField(event) {
        const { name, value } = event.target;
        setForm((current) => ({ ...current, [name]: value }));
        setFieldErrors((current) => ({ ...current, [name]: '' }));
        setResult(null);
    }

    async function submitEnquiry(event) {
        event.preventDefault();
        setResult(null);
        setFieldErrors({});
        if (!idempotencyKey.current) idempotencyKey.current = createIdempotencyKey();
        setSubmitting(true);
        try {
            const response = await fetch('/api/support/enquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, idempotencyKey: idempotencyKey.current }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                if (data.fields) setFieldErrors(data.fields);
                throw new Error(`${data.error || 'We could not send your enquiry. Your entries are still here; please try again.'}${data.referenceNumber ? ` Reference: ${data.referenceNumber}.` : ''}`);
            }
            setResult({ type: 'success', reference: data.referenceNumber, customerEmailSent: data.customerEmailStatus === 'sent' });
            idempotencyKey.current = '';
            setForm({ fullName: '', email: '', phone: '', category: 'general', orderNumber: '', subject: '', message: '', website: '' });
        } catch (error) {
            setResult({ type: 'error', message: error.message });
        } finally {
            setSubmitting(false);
        }
    }

    function openRelatedQuestion(id) {
        if (!id) return;
        setOpenFaq(id);
        requestAnimationFrame(() => document.getElementById(`faq-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }

    return (
        <div className="min-h-screen bg-[#f8f9fa]">
            <header className="relative overflow-hidden bg-stone-950 text-white">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(200,162,76,0.24),_transparent_55%)]" />
                <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-16 sm:px-6 sm:pb-20 sm:pt-20 lg:px-8">
                    <p className="text-xs font-bold uppercase tracking-[0.28em] text-amber-300">Step Into Style · Customer care</p>
                    <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
                        <div className="max-w-3xl">
                            <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">Here for every step.</h1>
                            <p className="mt-5 max-w-2xl text-base leading-7 text-stone-300 sm:text-lg">Find answers, check delivery information, or reach our team. We’ll help you move forward with confidence.</p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {supportEmail ? <a href={`mailto:${supportEmail}`} className="rounded-full bg-amber-300 px-5 py-3 text-sm font-semibold text-stone-950 transition hover:bg-amber-200">Email support</a> : null}
                            {whatsAppHref ? <a href={whatsAppHref} target="_blank" rel="noreferrer" className="rounded-full border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Chat on WhatsApp <span aria-hidden="true">↗</span></a> : null}
                        </div>
                    </div>
                    <nav aria-label="Customer support sections" className="mt-10 grid gap-2 border-t border-white/15 pt-5 sm:grid-cols-3">
                        {sectionLinks.map((link) => <a key={link.href} href={link.href} className="group flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-stone-300 transition hover:bg-white/5 hover:text-white"><span className="text-xs text-amber-300">{link.number}</span><span className="font-semibold">{link.label}</span><span className="ml-auto transition group-hover:translate-x-1" aria-hidden="true">→</span></a>)}
                    </nav>
                </div>
            </header>

            <main className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:space-y-20 sm:px-6 sm:py-16 lg:px-8">
                <section id="contact-us" aria-labelledby="contact-heading" className="scroll-mt-24">
                    <div className="grid gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-12">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-700">01 · Contact us</p>
                            <h2 id="contact-heading" className="mt-3 text-3xl font-semibold text-stone-900">Let’s get you the right help.</h2>
                            <p className="mt-4 leading-7 text-stone-600">Send us a message and we’ll route it to the right person. Include your order number for order, payment, or delivery questions.</p>
                            <div className="mt-7 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                                <h3 className="font-semibold text-stone-900">Support details</h3>
                                {supportEmail ? <p className="mt-4 text-sm text-stone-600"><span className="block text-xs font-semibold uppercase tracking-wider text-stone-400">Email</span><a className="mt-1 inline-block font-medium text-stone-900 underline decoration-stone-300 underline-offset-4" href={`mailto:${supportEmail}`}>{supportEmail}</a></p> : null}
                                {contact.businessPhone ? <p className="mt-4 text-sm text-stone-600"><span className="block text-xs font-semibold uppercase tracking-wider text-stone-400">Phone</span><a className="mt-1 inline-block font-medium text-stone-900" href={`tel:${contact.businessPhone}`}>{contact.businessPhone}</a></p> : null}
                                {contact.supportHours ? <p className="mt-4 text-sm text-stone-600"><span className="block text-xs font-semibold uppercase tracking-wider text-stone-400">Support hours</span><span className="mt-1 inline-block">{contact.supportHours}</span></p> : null}
                                {contact.address ? <p className="mt-4 text-sm text-stone-600"><span className="block text-xs font-semibold uppercase tracking-wider text-stone-400">Location</span><span className="mt-1 inline-block">{[contact.address, contact.city, contact.county].filter(Boolean).join(', ')}</span></p> : null}
                            </div>
                            <p className="mt-4 text-xs leading-5 text-stone-500">For your security, never include your M-Pesa PIN, password, or one-time verification code.</p>
                        </div>

                        <form onSubmit={submitEnquiry} className="rounded-[2rem] border border-stone-200 bg-white p-5 shadow-sm sm:p-8" aria-describedby="form-feedback">
                            <div className="grid gap-5 sm:grid-cols-2">
                                <label className="block text-sm font-semibold text-stone-800">Full name *<input name="fullName" autoComplete="name" required minLength={2} maxLength={120} value={form.fullName} onChange={updateField} className={fieldClass} aria-invalid={Boolean(fieldErrors.fullName)} aria-describedby={fieldErrors.fullName ? 'error-fullName' : undefined} /></label>
                                <label className="block text-sm font-semibold text-stone-800">Email address *<input name="email" type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={updateField} className={fieldClass} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'error-email' : undefined} /></label>
                                <label className="block text-sm font-semibold text-stone-800">Phone number <span className="font-normal text-stone-500">(optional)</span><input name="phone" type="tel" autoComplete="tel" maxLength={40} value={form.phone} onChange={updateField} className={fieldClass} aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? 'error-phone' : undefined} /></label>
                                <label className="block text-sm font-semibold text-stone-800">Enquiry category *<select name="category" required value={form.category} onChange={updateField} className={fieldClass} aria-invalid={Boolean(fieldErrors.category)} aria-describedby={fieldErrors.category ? 'error-category' : undefined}>{SUPPORT_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                                {form.category === 'order' || form.category === 'payment_mpesa' || form.category === 'shipping' || form.category === 'returns_refunds' ? <label className="block text-sm font-semibold text-stone-800 sm:col-span-2">Order number {form.category === 'order' ? '*' : <span className="font-normal text-stone-500">(if available)</span>}<input name="orderNumber" maxLength={80} required={form.category === 'order'} value={form.orderNumber} onChange={updateField} className={fieldClass} aria-invalid={Boolean(fieldErrors.orderNumber)} aria-describedby={fieldErrors.orderNumber ? 'error-orderNumber' : undefined} /></label> : null}
                                <label className="block text-sm font-semibold text-stone-800 sm:col-span-2">Subject *<input name="subject" required minLength={3} maxLength={160} value={form.subject} onChange={updateField} className={fieldClass} aria-invalid={Boolean(fieldErrors.subject)} aria-describedby={fieldErrors.subject ? 'error-subject' : undefined} /></label>
                                <label className="block text-sm font-semibold text-stone-800 sm:col-span-2">How can we help? *<textarea name="message" required minLength={10} maxLength={5000} rows={6} value={form.message} onChange={updateField} className={`${fieldClass} resize-y`} aria-invalid={Boolean(fieldErrors.message)} aria-describedby={fieldErrors.message ? 'error-message' : undefined} /></label>
                            </div>
                            <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true"><label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={updateField} /></label></div>
                            {Object.entries(fieldErrors).filter(([, message]) => message).length ? <ul className="mt-4 list-inside list-disc rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert" aria-label="Form errors">{Object.entries(fieldErrors).filter(([, message]) => message).map(([field, message]) => <li id={`error-${field}`} key={field}><strong>{field.replace(/([A-Z])/g, ' $1')}:</strong> {message}</li>)}</ul> : null}
                            <p id="form-feedback" className="mt-4 min-h-6 text-sm" role="status" aria-live="polite">{result?.type === 'error' ? <span className="text-red-700">{result.message}</span> : null}{result?.type === 'success' ? <span className="font-medium text-emerald-800">Thanks — your enquiry is recorded. Reference: <strong>{result.reference}</strong>. {result.customerEmailSent ? 'A confirmation email has been sent.' : 'Our team will follow up using the contact details provided.'}</span> : null}</p>
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-stone-100 pt-5">
                                <p className="max-w-sm text-xs leading-5 text-stone-500">We use your details only to respond to this support request.</p>
                                <button type="submit" disabled={submitting} className="rounded-full bg-stone-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-wait disabled:opacity-60">{submitting ? 'Sending your enquiry…' : 'Send enquiry'}</button>
                            </div>
                        </form>
                    </div>
                </section>

                <section id="shipping-delivery" aria-labelledby="shipping-heading" className="scroll-mt-24 rounded-[2rem] bg-[#efece5] p-6 sm:p-10 lg:p-12">
                    <div className="max-w-3xl">
                        <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-800">02 · Shipping & delivery</p>
                        <h2 id="shipping-heading" className="mt-3 text-3xl font-semibold text-stone-900">Delivery, made clearer.</h2>
                        <p className="mt-4 leading-7 text-stone-600">Delivery details can vary by destination and order. The information below reflects the latest details configured by our team; anything not yet published can be confirmed by support.</p>
                    </div>
                    <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {[
                            ['Delivery locations', shippingValue(shipping.locations, 'Delivery availability is confirmed at checkout or by support.')],
                            ['Estimated timelines', shippingValue(shipping.timelines, 'Estimated timing is shown at checkout where available. The storefront currently indicates 1–3 working days.')],
                            ['Delivery charges', shippingValue(shipping.charges, 'Any applicable delivery charge is shown during checkout.')],
                            ['Order processing', shippingValue(shipping.processingTime)],
                            ['Order tracking', shippingValue(shipping.tracking)],
                            ['Delays & failed attempts', shippingValue(shipping.delaysAndAttempts)],
                            ['Updating delivery details', shippingValue(shipping.updateAddress)],
                            ['If you are unavailable', shippingValue(shipping.unavailableRecipient)],
                        ].map(([title, value]) => <article key={title} className="rounded-2xl border border-stone-200/80 bg-white p-5"><h3 className="font-semibold text-stone-900">{title}</h3><p className="mt-2 text-sm leading-6 text-stone-600">{value}</p></article>)}
                    </div>
                    <p className="mt-6 text-sm text-stone-600">Need help with a delivery? <a href="#contact-us" onClick={() => setForm((current) => ({ ...current, category: 'shipping' }))} className="font-semibold text-stone-900 underline underline-offset-4">Contact support about shipping</a>.</p>
                </section>

                <section id="help-center" aria-labelledby="help-heading" className="scroll-mt-24">
                    <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                        <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-700">03 · Help center</p><h2 id="help-heading" className="mt-3 text-3xl font-semibold text-stone-900">Answers to common questions.</h2><p className="mt-3 leading-7 text-stone-600">Search the help library or browse a topic. If you do not find what you need, our support team is one click away.</p></div>
                        <label className="block w-full text-sm font-semibold text-stone-800 md:max-w-sm">Search help articles<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “payment” or “delivery”…" className={fieldClass} /></label>
                    </div>
                    <div className="mt-6 flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Filter help questions by category">
                        {[{ value: 'all', label: 'All topics' }, ...FAQ_CATEGORIES].map((item) => <button key={item.value} type="button" onClick={() => setFaqCategory(item.value)} aria-pressed={faqCategory === item.value} className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold transition ${faqCategory === item.value ? 'bg-stone-950 text-white' : 'border border-stone-300 bg-white text-stone-600 hover:border-stone-500'}`}>{item.label}</button>)}
                    </div>
                    <div className="mt-5 space-y-3">
                        {filteredFaqs.map((faq) => <details key={faq.id} id={`faq-${faq.id}`} open={openFaq === faq.id} onToggle={(event) => setOpenFaq(event.currentTarget.open ? faq.id : (current) => current === faq.id ? '' : current)} className="group rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-stone-900 marker:hidden"><span>{faq.question}</span><span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-stone-100 text-lg transition group-open:rotate-45">+</span></summary>
                            <div className="pt-3 text-sm leading-7 text-stone-600"><p>{faq.answer || 'Please contact our support team for current information about this question.'}</p>{faq.related_questions?.length ? <div className="mt-3 flex flex-wrap gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-stone-400">Related:</span>{faq.related_questions.map((id) => { const related = (faqs || []).find((item) => item.id === id); return related ? <button key={id} type="button" onClick={() => openRelatedQuestion(id)} className="text-xs font-semibold text-stone-800 underline underline-offset-2">{related.question}</button> : null; })}</div> : null}<Link href="#contact-us" onClick={() => setForm((current) => ({ ...current, category: faq.category === 'payments' ? 'payment_mpesa' : faq.category === 'returns' ? 'returns_refunds' : faq.category === 'accounts' ? 'account' : faq.category === 'products' ? 'product' : faq.category === 'shipping' ? 'shipping' : faq.category === 'orders' ? 'order' : 'general' }))} className="mt-4 inline-flex rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-800 transition hover:bg-stone-50">Still need help? Contact support</Link></div>
                        </details>)}
                        {!filteredFaqs.length ? <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center"><p className="font-semibold text-stone-800">No matching help articles</p><p className="mt-2 text-sm text-stone-600">Try a different search or contact our team directly.</p><Link href="#contact-us" className="mt-4 inline-flex rounded-full bg-stone-950 px-5 py-2.5 text-sm font-semibold text-white">Contact support</Link></div> : null}
                    </div>
                    <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl bg-stone-950 p-6 text-white sm:flex-row sm:items-center sm:p-8"><div><h3 className="text-xl font-semibold">Still need a hand?</h3><p className="mt-1 text-sm text-stone-300">Tell us what is going on and include your order number if you have one.</p></div><a href="#contact-us" className="shrink-0 rounded-full bg-amber-300 px-5 py-3 text-sm font-semibold text-stone-950">Contact our team</a></div>
                </section>
            </main>
        </div>
    );
}
