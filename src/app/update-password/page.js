'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getPasswordIssues } from '@/lib/auth/password';
import { useToast } from '@/components/ui/ToastProvider';

function UpdatePasswordForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { push } = useToast();
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [visible, setVisible] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const flow = searchParams.get('flow') === 'activation' ? 'activation' : 'recovery';
    const linkError = searchParams.get('error');
    const issues = getPasswordIssues(password);

    async function submit(event) {
        event.preventDefault();
        setError('');
        if (issues.length) {
            setError(issues[0]);
            return;
        }
        if (password !== confirmation) {
            setError('The passwords do not match.');
            return;
        }

        setSubmitting(true);
        try {
            const response = await fetch('/api/auth/password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password, confirmation, flow }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to update your password.');
            push(flow === 'activation' ? 'Your account is active. You can now sign in.' : 'Your password has been updated.', 'success');
            router.replace('/auth/login?password-updated=1');
        } catch (submitError) {
            setError(submitError.message || 'This password link is invalid or expired. Request a new one.');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="mx-auto max-w-md px-4 py-16 sm:px-6 lg:px-8">
            <div className="rounded-[2rem] border border-stone-200 bg-white p-8 shadow-sm">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Account security</p>
                <h1 className="mt-2 text-3xl font-semibold text-stone-900">{flow === 'activation' ? 'Set your password' : 'Update your password'}</h1>
                <p className="mt-3 text-sm text-stone-600">Choose a strong password with at least 12 characters, an uppercase and lowercase letter, and a number.</p>
                {linkError ? <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">This link is invalid, expired, or has already been used. Request a new password link to continue.</div> : null}
                {error ? <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div> : null}
                <form onSubmit={submit} className="mt-8 space-y-4">
                    <div>
                        <label htmlFor="new-password" className="mb-2 block text-sm font-semibold text-stone-800">New password</label>
                        <div className="flex rounded-2xl border border-stone-300 bg-stone-50 focus-within:border-stone-500">
                            <input id="new-password" required maxLength={128} autoComplete="new-password" type={visible ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 rounded-2xl bg-transparent px-4 py-3 outline-none" />
                            <button type="button" onClick={() => setVisible((value) => !value)} className="px-4 text-sm text-stone-600" aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? 'Hide' : 'Show'}</button>
                        </div>
                        <p className={`mt-2 text-xs ${password && !issues.length ? 'text-emerald-700' : 'text-stone-500'}`}>{password && !issues.length ? 'Password strength: strong' : 'Use 12+ characters, upper/lowercase letters, and a number.'}</p>
                    </div>
                    <div>
                        <label htmlFor="confirm-password" className="mb-2 block text-sm font-semibold text-stone-800">Confirm new password</label>
                        <input id="confirm-password" required maxLength={128} autoComplete="new-password" type={visible ? 'text' : 'password'} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-stone-500" />
                    </div>
                    <button disabled={submitting || Boolean(linkError)} className="w-full rounded-full bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-60">{submitting ? 'Saving…' : 'Save new password'}</button>
                </form>
                <p className="mt-6 text-sm text-stone-600"><Link href="/forgot-password" className="font-semibold text-black hover:underline">Request another password link</Link></p>
            </div>
        </div>
    );
}

export default function UpdatePasswordPage() {
    return <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16 text-sm text-stone-600">Loading…</div>}><UpdatePasswordForm /></Suspense>;
}
