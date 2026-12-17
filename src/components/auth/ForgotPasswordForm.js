'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/ToastProvider';

export default function ForgotPasswordForm() {
    const { push } = useToast();
    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    async function submit(event) {
        event.preventDefault();
        setSubmitting(true);
        setSubmitted(false);
        try {
            const supabase = createSupabaseBrowserClient();
            const redirectTo = new URL('/auth/confirm?flow=recovery&next=%2Fupdate-password', window.location.origin).toString();
            const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
            if (error) throw error;
            setSubmitted(true);
            push('If an account exists for that email, password reset instructions are on the way.', 'success');
        } catch {
            push('We could not submit the request right now. Please try again later.', 'error');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="mx-auto max-w-md px-4 py-16 sm:px-6 lg:px-8">
            <div className="rounded-[2rem] border border-stone-200 bg-white p-8 shadow-sm">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Account security</p>
                <h1 className="mt-2 text-3xl font-semibold text-stone-900">Forgot password?</h1>
                <p className="mt-3 text-sm text-stone-600">Enter the email address associated with your Stylehyip account. We’ll send instructions if an account matches.</p>
                {submitted ? <p role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">If an account exists for that email, password reset instructions are on the way.</p> : null}
                <form onSubmit={submit} className="mt-8 space-y-4">
                    <div>
                        <label htmlFor="recovery-email" className="mb-2 block text-sm font-semibold text-stone-800">Email address</label>
                        <input id="recovery-email" required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-stone-500" />
                    </div>
                    <button disabled={submitting} className="w-full rounded-full bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-60">
                        {submitting ? 'Sending…' : 'Send reset instructions'}
                    </button>
                </form>
                <p className="mt-6 text-sm text-stone-600">Remembered your password? <Link href="/auth/login" className="font-semibold text-black hover:underline">Sign in</Link></p>
            </div>
        </div>
    );
}
