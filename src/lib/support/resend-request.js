const EMAIL_API_URL = 'https://api.resend.com/emails';

export async function postResendEmail({ apiKey, from, to, subject, html, replyTo, fetchImpl = fetch }) {
    if (!apiKey) throw new Error('Resend is not configured: RESEND_API_KEY is missing.');
    if (!from) throw new Error('Resend is not configured: RESEND_FROM_EMAIL is missing.');
    if (!to || !subject || !html) throw new Error('A recipient, subject, and email body are required.');
    const response = await fetchImpl(EMAIL_API_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 180), html, ...(replyTo ? { reply_to: replyTo } : {}) }),
        signal: AbortSignal.timeout(12_000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.id) throw new Error(result.message || `Resend rejected the message (${response.status}).`);
    return result.id;
}
