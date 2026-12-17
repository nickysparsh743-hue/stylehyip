'use client';

import { useState } from 'react';
import { getPasswordIssues } from '@/lib/auth/password';
import { useToast } from '@/components/ui/ToastProvider';

export default function ChangePasswordCard() {
    const { push } = useToast();
    const [currentPassword, setCurrentPassword] = useState('');
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [visible, setVisible] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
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
            const response = await fetch('/api/auth/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword, password, confirmation }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to change your password.');
            setCurrentPassword('');
            setPassword('');
            setConfirmation('');
            push('Your password has been changed. A security notification will be sent to your email.', 'success');
        } catch (submitError) {
            setError(submitError.message || 'Unable to change your password.');
            push(submitError.message || 'Unable to change your password.', 'error');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <section className="rounded-[2rem] border border-stone-200 bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Account security</p>
            <h2 className="mt-2 text-xl font-semibold text-stone-900">Change password</h2>
            <p className="mt-2 text-sm text-stone-600">Confirm your current password before choosing a new one.</p>
            {error ? <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
            <form onSubmit={submit} className="mt-6 space-y-4">
                <div>
                    <label htmlFor="current-password" className="mb-2 block text-sm font-semibold text-stone-800">Current password</label>
                    <div className="flex rounded-2xl border border-stone-300 bg-stone-50 focus-within:border-stone-500">
                        <input id="current-password" required autoComplete="current-password" type={visible ? 'text' : 'password'} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="min-w-0 flex-1 rounded-2xl bg-transparent px-4 py-3 outline-none" />
                        <button type="button" onClick={() => setVisible((value) => !value)} className="px-4 text-sm text-stone-600" aria-label={visible ? 'Hide passwords' : 'Show passwords'}>{visible ? 'Hide' : 'Show'}</button>
                    </div>
                </div>
                <div>
                    <label htmlFor="profile-new-password" className="mb-2 block text-sm font-semibold text-stone-800">New password</label>
                    <input id="profile-new-password" required maxLength={128} autoComplete="new-password" type={visible ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-stone-500" />
                    <p className={`mt-2 text-xs ${password && !issues.length ? 'text-emerald-700' : 'text-stone-500'}`}>{password && !issues.length ? 'Password strength: strong' : 'Use at least 12 characters with uppercase and lowercase letters and a number.'}</p>
                </div>
                <div>
                    <label htmlFor="profile-confirm-password" className="mb-2 block text-sm font-semibold text-stone-800">Confirm new password</label>
                    <input id="profile-confirm-password" required maxLength={128} autoComplete="new-password" type={visible ? 'text' : 'password'} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-stone-500" />
                </div>
                <button disabled={submitting} className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition disabled:opacity-60">{submitting ? 'Updating…' : 'Update password'}</button>
            </form>
        </section>
    );
}
