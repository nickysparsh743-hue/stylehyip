import test from 'node:test';
import assert from 'node:assert/strict';
import { postResendEmail } from '../../src/lib/support/resend-request.js';

const message = { apiKey: 'test-only-key', from: 'Step Into Style <support@example.test>', to: 'customer@example.test', subject: 'Support\r\nBcc: attacker@example.test', html: '<p>Received</p>' };

function mockResponse(status, body) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('Resend adapter sends a server-authenticated request and returns the provider ID', async () => {
    let captured;
    const id = await postResendEmail({
        ...message, replyTo: 'support@example.test', fetchImpl: async (url, options) => {
            captured = { url, options, body: JSON.parse(options.body) };
            return mockResponse(200, { id: 'email_test_123' });
        }
    });
    assert.equal(id, 'email_test_123');
    assert.equal(captured.url, 'https://api.resend.com/emails');
    assert.equal(captured.options.headers.Authorization, 'Bearer test-only-key');
    assert.equal(captured.body.to[0], message.to);
    assert.equal(captured.body.reply_to, 'support@example.test');
    assert.equal(captured.body.subject, 'Support Bcc: attacker@example.test');
});

test('Resend provider rejection is surfaced and missing provider IDs are not treated as success', async () => {
    await assert.rejects(postResendEmail({ ...message, fetchImpl: async () => mockResponse(422, { message: 'Invalid recipient' }) }), /Invalid recipient/);
    await assert.rejects(postResendEmail({ ...message, fetchImpl: async () => mockResponse(200, {}) }), /Resend rejected/);
});

test('Resend adapter requires server credentials and propagates network failures', async () => {
    await assert.rejects(postResendEmail({ ...message, apiKey: '', fetchImpl: async () => { throw new Error('must not call'); } }), /RESEND_API_KEY/);
    await assert.rejects(postResendEmail({ ...message, from: '', fetchImpl: async () => { throw new Error('must not call'); } }), /RESEND_FROM_EMAIL/);
    await assert.rejects(postResendEmail({ ...message, fetchImpl: async () => { throw new Error('network timeout'); } }), /network timeout/);
});
