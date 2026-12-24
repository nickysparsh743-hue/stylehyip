'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import { ENQUIRY_STATUSES, SUPPORT_CATEGORIES, categoryLabel } from '@/lib/support/constants';

const inputClass = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
const emailStatusLabel = { sent: 'Sent', failed: 'Failed', pending: 'Pending', disabled: 'Disabled' };

function formatDate(value) {
    return new Date(value).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function SupportEnquiriesManager() {
    const { push } = useToast();
    const [enquiries, setEnquiries] = useState([]);
    const [stats, setStats] = useState(null);
    const [admins, setAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [totalCount, setTotalCount] = useState(0);
    const [category, setCategory] = useState('');
    const [status, setStatus] = useState('');
    const [selected, setSelected] = useState(null);
    const [messages, setMessages] = useState([]);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState('');
    const [reply, setReply] = useState('');
    const deepLinkHandled = useRef(false);

    const openEnquiry = useCallback(async (enquiry) => {
        setSelected(enquiry);
        setNote('');
        setReply('');
        try {
            const response = await fetch(`/api/admin/support/enquiries?id=${encodeURIComponent(enquiry.id)}`, { cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load enquiry details.');
            setSelected(data.enquiry);
            setMessages(data.messages || []);
        } catch (error) { push(error.message, 'error'); }
    }, [push]);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (category) params.set('category', category);
            if (status) params.set('status', status);
            params.set('page', String(page));
            const response = await fetch(`/api/admin/support/enquiries?${params}`, { cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load enquiries.');
            setEnquiries(data.enquiries || []);
            setStats(data.stats || null);
            setAdmins(data.admins || []);
            setHasMore(Boolean(data.hasMore));
            setTotalCount(data.count || 0);
            if (!deepLinkHandled.current) {
                deepLinkHandled.current = true;
                const id = new URLSearchParams(window.location.search).get('id');
                if (id) await openEnquiry({ id });
            }
        } catch (error) {
            push(error.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [category, openEnquiry, page, push, search, status]);

    useEffect(() => {
        const timer = window.setTimeout(() => { void load(); }, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    async function update(action, values) {
        if (!selected) return;
        setBusy(true);
        try {
            const response = await fetch('/api/admin/support/enquiries', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: selected.id, action, ...values }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to update this enquiry.');
            push(action === 'reply' ? 'Customer reply sent.' : action === 'note' ? 'Internal note saved.' : 'Enquiry updated.', 'success');
            if (action === 'note') setNote('');
            if (action === 'reply') setReply('');
            await openEnquiry(selected);
            await load();
        } catch (error) { push(error.message, 'error'); } finally { setBusy(false); }
    }

    return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <header><p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Customer support</p><h1 className="mt-2 text-3xl font-semibold text-stone-900">Customer enquiries</h1><p className="mt-2 text-sm text-stone-600">Review incoming requests, keep internal notes, assign work, and reply to customers.</p></header>
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
                ['Total enquiries', stats?.total ?? '—'], ['New', stats?.new ?? '—'], ['Pending', stats?.pending ?? '—'], ['Resolved', stats?.resolved ?? '—'],
                ['Top category', stats?.byCategory ? (Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1])[0]?.[0] || '—') : '—'],
            ].map(([label, value]) => <div key={label} className="rounded-2xl border border-stone-200 bg-white p-4"><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</p><p className="mt-2 text-2xl font-semibold text-stone-900">{label === 'Top category' ? categoryLabel(value) : value}</p></div>)}
        </div>
        {stats?.byCategory ? <div className="mt-3 flex flex-wrap gap-2" aria-label="Enquiries by category">{Object.entries(stats.byCategory).map(([key, count]) => <span key={key} className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-600">{categoryLabel(key)} <strong className="ml-1 text-stone-900">{count}</strong></span>)}</div> : null}
        <div className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 md:grid-cols-[minmax(0,1fr)_200px_220px_auto]">
            <label className="sr-only" htmlFor="support-search">Search enquiries</label><input id="support-search" value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Search name, email, reference, subject" className={inputClass} />
            <label className="sr-only" htmlFor="support-category">Filter by category</label><select id="support-category" value={category} onChange={(event) => { setPage(1); setCategory(event.target.value); }} className={inputClass}><option value="">All categories</option>{SUPPORT_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            <label className="sr-only" htmlFor="support-status">Filter by status</label><select id="support-status" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className={inputClass}><option value="">All statuses</option>{ENQUIRY_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            <button type="button" onClick={load} className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50">Refresh</button>
        </div>

        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section aria-label="Enquiry list" className="space-y-3">
                {loading ? <p className="rounded-2xl bg-white p-8 text-center text-sm text-stone-500">Loading enquiries…</p> : null}
                {!loading && !enquiries.length ? <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">No enquiries match these filters.</p> : null}
                {enquiries.map((item) => <button type="button" key={item.id} onClick={() => openEnquiry(item)} className={`w-full rounded-2xl border bg-white p-5 text-left transition hover:border-stone-400 hover:shadow-sm ${selected?.id === item.id ? 'border-stone-900 ring-1 ring-stone-900' : 'border-stone-200'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{item.reference_number} · {categoryLabel(item.category)}</p><h2 className="mt-1 font-semibold text-stone-900">{item.subject}</h2></div><span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">{ENQUIRY_STATUSES.find((option) => option.value === item.status)?.label || item.status}</span></div>
                    <p className="mt-2 text-sm text-stone-600">{item.full_name} · {item.email}</p><p className="mt-1 text-xs text-stone-400">{formatDate(item.created_at)}{item.order_number ? ` · Order ${item.order_number}` : ''}</p>
                </button>)}
                {!loading && totalCount > 0 ? <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3 text-sm"><span className="text-stone-600">Page {page} · {totalCount} total</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-full border border-stone-300 px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button><button type="button" disabled={!hasMore} onClick={() => setPage((current) => current + 1)} className="rounded-full border border-stone-300 px-3 py-1.5 font-semibold disabled:opacity-40">Next</button></div></div> : null}
            </section>

            <section aria-label="Selected enquiry details" className="min-w-0">
                {!selected ? <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">Select an enquiry to review its full details and activity.</div> : <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{selected.reference_number}</p><h2 className="mt-1 text-xl font-semibold text-stone-900">{selected.subject}</h2></div><button type="button" onClick={() => setSelected(null)} className="rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-600">Close details</button></div>
                    <div className="mt-5 grid gap-4 sm:grid-cols-2"><div><p className="text-xs font-semibold uppercase text-stone-400">Customer</p><p className="mt-1 text-sm font-semibold text-stone-900">{selected.full_name}</p><a className="text-sm text-stone-600 underline" href={`mailto:${selected.email}`}>{selected.email}</a>{selected.phone ? <p className="mt-1 text-sm text-stone-600">{selected.phone}</p> : null}</div><div><p className="text-xs font-semibold uppercase text-stone-400">Request</p><p className="mt-1 text-sm text-stone-700">{categoryLabel(selected.category)}</p><p className="mt-1 text-xs text-stone-500">Submitted {formatDate(selected.created_at)}</p>{selected.order_number ? <p className="mt-1 text-sm text-stone-700">Order: {selected.order_number}</p> : null}</div></div>
                    <div className="mt-5 rounded-xl bg-stone-50 p-4"><p className="whitespace-pre-wrap text-sm leading-6 text-stone-700">{selected.message}</p></div>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">Status<select value={selected.status} onChange={(event) => void update('status', { status: event.target.value })} disabled={busy} className={`${inputClass} mt-2 normal-case tracking-normal text-stone-800`}>{ENQUIRY_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                        <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">Assigned administrator<select value={selected.assigned_to || ''} onChange={(event) => void update('assign', { assignedTo: event.target.value || null })} disabled={busy} className={`${inputClass} mt-2 normal-case tracking-normal text-stone-800`}><option value="">Unassigned</option>{admins.map((person) => <option key={person.id} value={person.id}>{person.full_name || 'Administrator'}</option>)}</select></label>
                    </div>
                    <div className="mt-5 grid gap-2 rounded-xl border border-stone-200 p-4 sm:grid-cols-2"><p className="text-sm text-stone-700">Admin email: <strong>{emailStatusLabel[selected.admin_email_status] || selected.admin_email_status}</strong></p><p className="text-sm text-stone-700">Customer acknowledgement: <strong>{emailStatusLabel[selected.customer_email_status] || selected.customer_email_status}</strong></p>{selected.email_error ? <p className="text-xs text-red-700 sm:col-span-2">Delivery issue: {selected.email_error}</p> : null}</div>
                    <div className="mt-6 space-y-4 border-t border-stone-100 pt-5">
                        <form onSubmit={(event) => { event.preventDefault(); void update('note', { body: note }); }}><label className="block text-sm font-semibold text-stone-800">Internal note<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={5000} className={`${inputClass} mt-2`} placeholder="Visible to administrators only" /></label><button disabled={busy || note.trim().length < 2} className="mt-2 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 disabled:opacity-50">Add internal note</button></form>
                        <form onSubmit={(event) => { event.preventDefault(); void update('reply', { body: reply }); }}><label className="block text-sm font-semibold text-stone-800">Reply to customer<textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={4} maxLength={5000} className={`${inputClass} mt-2`} placeholder="This message will be emailed to the customer" /></label><button disabled={busy || reply.trim().length < 2} className="mt-2 rounded-full bg-stone-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Working…' : 'Send email reply'}</button></form>
                    </div>
                    <div className="mt-6 border-t border-stone-100 pt-5"><h3 className="font-semibold text-stone-900">Enquiry activity</h3>{messages.length ? <ul className="mt-3 space-y-3">{messages.map((message) => <li key={message.id} className="rounded-xl bg-stone-50 p-3"><div className="flex justify-between gap-3 text-xs font-semibold uppercase tracking-wide text-stone-500"><span>{message.visibility === 'internal' ? 'Internal note' : `Customer email · ${message.email_status || 'sent'}`}</span><time>{formatDate(message.created_at)}</time></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-stone-700">{message.body}</p></li>)}</ul> : <p className="mt-2 text-sm text-stone-500">No notes or replies yet.</p>}</div>
                </article>}
            </section>
        </div>
    </div>;
}
