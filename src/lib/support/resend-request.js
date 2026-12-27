function cleanHeader(value, name) {
    const cleaned = String(value || '').replace(/[\r\n]+/g, ' ').trim();
    if (!cleaned) throw new Error(`${name} is required.`);
    return cleaned;
}

export async function postResendEmail({ apiKey, from, to, subject, html, replyTo, fetchImpl = fetch }) {
    if (!apiKey) throw new Error('RESEND_API_KEY is required.');
    if (!from) throw new Error('RESEND_FROM_EMAIL is required.');

    const payload = {
        from: cleanHeader(from, 'RESEND_FROM_EMAIL'),
        to: [cleanHeader(to, 'Recipient')],
        subject: cleanHeader(subject, 'Subject'),
        html: String(html || ''),
    };
    if (replyTo) payload.reply_to = cleanHeader(replyTo, 'Reply-to address');

    const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    let result = {};
    try {
        result = await response.json();
    } catch {
        // The provider may return an empty or non-JSON response for errors.
    }
    if (!response.ok) throw new Error(result.message || `Resend rejected the request (${response.status}).`);
    if (!result.id) throw new Error('Resend rejected the request: the response did not include an email ID.');
    return result.id;
}