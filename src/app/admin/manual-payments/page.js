'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';

export default function ManualPaymentsPage() {
    const { push } = useToast();
    const [submissions, setSubmissions] = useState([]);
    const [notes, setNotes] = useState({});
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch('/api/admin/manual-payments', { cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load payment references.');
            setSubmissions(data.submissions || []);
        } catch (error) {
            push(error.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [push]);

    useEffect(() => {
        const timer = window.setTimeout(() => void load(), 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    async function review(submission, action) {
        const reason = String(notes[submission.id] || '').trim();
        const minimumNoteLength = action === 'approve' ? 20 : 8;
        if (reason.length < minimumNoteLength) {
            push(action === 'approve'
                ? 'Describe the merchant-record evidence in at least 20 characters.'
                : 'Enter a rejection reason in at least 8 characters.', 'error');
            return;
        }
        if (action === 'approve' && !window.confirm('Confirm that you verified this receipt against the merchant M-Pesa records?')) return;
        setBusyId(submission.id);
        try {
            const response = await fetch('/api/admin/manual-payments', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paymentId: submission.id, action, reason }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to review this reference.');
            push(action === 'approve' ? 'Verified payment approved; order confirmed.' : 'Reference rejected; order remains unpaid.', 'success');
            setNotes((current) => ({ ...current, [submission.id]: '' }));
            await load();
        } catch (error) {
            push(error.message, 'error');
        } finally {
            setBusyId('');
        }
    }

    return (
        <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Admin · Payments</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">Manual M-Pesa verification</h1>
                    <p className="mt-3 max-w-3xl text-sm leading-6 text-stone-600">A submitted receipt is only a customer claim. Verify its code, amount, phone and transaction in the merchant M-Pesa records before approving. Approval and rejection are recorded in the order audit trail.</p>
                </div>
                <button type="button" onClick={() => void load()} className="rounded-full border border-stone-300 px-4 py-2 text-sm">Refresh</button>
            </div>

            {loading ? <p className="mt-8 text-stone-500">Loading references…</p> : submissions.length === 0 ? (
                <p className="mt-8 rounded-2xl border border-stone-200 bg-stone-50 p-8 text-stone-600">No M-Pesa references are awaiting review.</p>
            ) : (
                <div className="mt-8 space-y-4">
                    {submissions.map((submission) => (
                        <article key={submission.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div><p className="text-xs uppercase text-stone-500">Order</p><p className="mt-1 font-semibold">{submission.order?.order_reference || submission.order_id}</p><p className="text-sm text-stone-600">{submission.order?.customer_name || 'Customer'}</p></div>
                                <div><p className="text-xs uppercase text-stone-500">Submitted receipt</p><p className="mt-1 font-mono text-lg font-semibold">{submission.manual_reference}</p><p className="text-xs text-stone-500">Submitted {new Date(submission.created_at).toLocaleString()}</p></div>
                                <div><p className="text-xs uppercase text-stone-500">Claimed payment</p><p className="mt-1 font-semibold">KES {Number(submission.amount).toLocaleString('en-KE')}</p><p className="text-sm text-stone-600">Phone: {submission.payer_phone || submission.phone_number || '—'}</p></div>
                                <div><p className="text-xs uppercase text-stone-500">Verification status</p><p className="mt-1 font-semibold">Awaiting administrator review</p><p className="mt-2 text-xs uppercase text-stone-500">Expected amount</p><p className="text-sm font-semibold">KES {Number(submission.order?.total || 0).toLocaleString('en-KE')}</p><p className="text-xs text-stone-600">Order remains unpaid until verified.</p></div>
                            </div>
                            <section className="mt-5 rounded-xl bg-stone-50 p-4">
                                <h2 className="text-sm font-semibold text-stone-800">Payment initiation attempts</h2>
                                {submission.attempts?.length ? <ul className="mt-2 space-y-2 text-xs text-stone-600">{submission.attempts.map((attempt, index) => <li key={`${attempt.created_at}-${index}`} className="rounded-lg border border-stone-200 bg-white p-3"><span className="font-semibold">{attempt.status}</span> · initiated {new Date(attempt.created_at).toLocaleString()} · KES {Number(attempt.amount).toLocaleString('en-KE')}{attempt.result_description ? <p className="mt-1">{attempt.result_description}</p> : null}</li>)}</ul> : <p className="mt-2 text-xs text-stone-500">No STK attempt is associated with this order.</p>}
                            </section>
                            <section className="mt-4 rounded-xl border border-stone-200 p-4">
                                <h2 className="text-sm font-semibold text-stone-800">Verification history</h2>
                                {submission.verificationHistory?.length ? <ol className="mt-2 space-y-2 text-xs text-stone-600">{submission.verificationHistory.map((event, index) => <li key={`${event.created_at}-${index}`}><span className="font-medium">{new Date(event.created_at).toLocaleString()} · {event.event_type.replaceAll('_', ' ')}</span><p>{event.description}</p>{event.reference ? <p>Reference: {event.reference}</p> : null}</li>)}</ol> : <p className="mt-2 text-xs text-stone-500">No previous review activity.</p>}
                            </section>
                            <label className="mt-5 block text-sm font-medium text-stone-700" htmlFor={`review-note-${submission.id}`}>Verification note or rejection reason</label>
                            <textarea id={`review-note-${submission.id}`} value={notes[submission.id] || ''} onChange={(event) => setNotes((current) => ({ ...current, [submission.id]: event.target.value }))} maxLength={1000} rows={2} className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 text-sm" placeholder="For approval, describe the matching merchant transaction, amount and phone. Approval requires at least 20 characters of evidence." />
                            <div className="mt-4 flex flex-wrap gap-3">
                                <button type="button" disabled={busyId === submission.id} onClick={() => void review(submission, 'approve')} className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Approve verified payment</button>
                                <button type="button" disabled={busyId === submission.id} onClick={() => void review(submission, 'reject')} className="rounded-full border border-rose-300 px-5 py-2.5 text-sm font-semibold text-rose-700 disabled:opacity-50">Reject reference</button>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </main>
    );
}
