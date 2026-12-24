'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import { FAQ_CATEGORIES } from '@/lib/support/constants';

const emptyFaq = { category: 'orders', question: '', answer: '', sort_order: 10, is_active: true, related_questions: [] };
const fieldClass = 'mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';

export default function SupportFaqManager() {
    const { push } = useToast();
    const [faqs, setFaqs] = useState([]);
    const [form, setForm] = useState(emptyFaq);
    const [editingId, setEditingId] = useState('');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch('/api/admin/support/faqs', { cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load help articles.');
            setFaqs(data.faqs || []);
        } catch (error) { push(error.message, 'error'); } finally { setLoading(false); }
    }, [push]);
    useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

    function startEdit(faq) {
        setEditingId(faq.id);
        setForm({ category: faq.category, question: faq.question, answer: faq.answer, sort_order: faq.sort_order, is_active: faq.is_active, related_questions: faq.related_questions || [] });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function save(event) {
        event.preventDefault();
        setSaving(true);
        try {
            const response = await fetch('/api/admin/support/faqs', {
                method: editingId ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, ...(editingId ? { id: editingId } : {}), sort_order: Number(form.sort_order) }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to save help article.');
            push(editingId ? 'Help article updated.' : 'Help article created.', 'success');
            setForm(emptyFaq);
            setEditingId('');
            await load();
        } catch (error) { push(error.message, 'error'); } finally { setSaving(false); }
    }

    async function remove(id) {
        if (!window.confirm('Delete this help article?')) return;
        try {
            const response = await fetch('/api/admin/support/faqs', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to delete help article.');
            push('Help article deleted.', 'success');
            if (editingId === id) { setEditingId(''); setForm(emptyFaq); }
            await load();
        } catch (error) { push(error.message, 'error'); }
    }

    const filtered = faqs.filter((faq) => `${faq.question} ${faq.answer} ${faq.category}`.toLowerCase().includes(search.toLowerCase()));

    return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <header><p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Customer support</p><h1 className="mt-2 text-3xl font-semibold text-stone-900">Help Center FAQs</h1><p className="mt-2 text-sm text-stone-600">Questions and answers are published on the Contact page when active. Avoid adding unconfirmed business policies.</p></header>
        <form onSubmit={save} className="mt-7 rounded-[1.5rem] border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold text-stone-900">{editingId ? 'Edit help article' : 'Add a help article'}</h2>{editingId ? <button type="button" onClick={() => { setEditingId(''); setForm(emptyFaq); }} className="text-sm font-semibold text-stone-600 underline">Cancel editing</button> : null}</div>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
                <label className="block text-sm font-semibold text-stone-800">Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className={fieldClass}>{FAQ_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                <label className="block text-sm font-semibold text-stone-800">Display order<input type="number" min="0" max="10000" step="1" value={form.sort_order} onChange={(event) => setForm({ ...form, sort_order: event.target.value })} className={fieldClass} /></label>
                <label className="block text-sm font-semibold text-stone-800 md:col-span-2">Question<input required minLength="5" maxLength="240" value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} className={fieldClass} /></label>
                <label className="block text-sm font-semibold text-stone-800 md:col-span-2">Answer<textarea required minLength="1" maxLength="5000" rows="5" value={form.answer} onChange={(event) => setForm({ ...form, answer: event.target.value })} className={fieldClass} /></label>
                <fieldset className="rounded-xl border border-stone-200 p-4 md:col-span-2"><legend className="px-1 text-sm font-semibold text-stone-800">Related questions <span className="font-normal text-stone-500">(optional, up to 10)</span></legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{faqs.filter((faq) => faq.id !== editingId).map((faq) => <label key={faq.id} className="flex items-start gap-2 text-sm text-stone-700"><input type="checkbox" checked={form.related_questions.includes(faq.id)} disabled={!form.related_questions.includes(faq.id) && form.related_questions.length >= 10} onChange={(event) => setForm({ ...form, related_questions: event.target.checked ? [...form.related_questions, faq.id] : form.related_questions.filter((id) => id !== faq.id) })} className="mt-0.5 h-4 w-4 accent-stone-900" /><span>{faq.question}</span></label>)}</div>{!faqs.filter((faq) => faq.id !== editingId).length ? <p className="mt-2 text-xs text-stone-500">Save more articles before linking related questions.</p> : null}</fieldset>
                <label className="flex items-center gap-3 text-sm font-semibold text-stone-800"><input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} className="h-5 w-5 accent-stone-900" />Published to customers</label>
            </div>
            <div className="mt-5 flex justify-end"><button type="submit" disabled={saving} className="rounded-full bg-stone-950 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : editingId ? 'Save article' : 'Create article'}</button></div>
        </form>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="faq-admin-search">Search FAQ entries</label><input id="faq-admin-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search questions and answers" className={fieldClass} /><button type="button" onClick={load} className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700">Refresh</button></div>
        <div className="mt-5 space-y-3">{loading ? <p className="rounded-xl bg-white p-6 text-sm text-stone-500">Loading help articles…</p> : null}{!loading && !filtered.length ? <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-500">No articles found.</p> : null}{filtered.map((faq) => <article key={faq.id} className="rounded-2xl border border-stone-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-wide text-stone-500"><span>{FAQ_CATEGORIES.find((item) => item.value === faq.category)?.label || faq.category}</span><span>·</span><span>Order {faq.sort_order}</span><span>·</span><span className={faq.is_active ? 'text-emerald-700' : 'text-stone-400'}>{faq.is_active ? 'Published' : 'Hidden'}</span></div><h2 className="mt-2 font-semibold text-stone-900">{faq.question}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-stone-600">{faq.answer}</p></div><div className="flex gap-2"><button type="button" onClick={() => startEdit(faq)} className="rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700">Edit</button><button type="button" onClick={() => void remove(faq.id)} className="rounded-full border border-red-200 px-4 py-2 text-xs font-semibold text-red-700">Delete</button></div></div></article>)}</div>
    </div>;
}
