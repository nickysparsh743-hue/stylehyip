import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORT_CATEGORIES } from '../../src/lib/support/constants.js';
import { cleanText, validateEnquiry } from '../../src/lib/support/validation.js';

const validSubmission = {
    fullName: 'Alex Customer',
    email: 'ALEX@example.com',
    phone: '+254 700 123 456',
    category: 'general',
    orderNumber: '',
    subject: 'Product question',
    message: 'Could you help me with this product?',
    idempotencyKey: '8c5b2e38-7a9f-4f78-9b11-10a0f3e4877a',
};

test('support enquiry validation accepts valid inputs and normalizes them', () => {
    const result = validateEnquiry(validSubmission);
    assert.deepEqual(result.errors, {});
    assert.equal(result.enquiry.email, 'alex@example.com');
    assert.equal(result.enquiry.phone, validSubmission.phone);
    assert.equal(result.enquiry.idempotency_key, validSubmission.idempotencyKey);
});

test('all configured enquiry categories are recognized', () => {
    for (const { value } of SUPPORT_CATEGORIES) {
        const result = validateEnquiry({ ...validSubmission, category: value, orderNumber: value === 'order' ? 'ORD-123' : '' });
        assert.equal(result.errors.category, undefined);
    }
});

test('order enquiries require an order number and invalid fields are rejected', () => {
    const result = validateEnquiry({ ...validSubmission, category: 'order', orderNumber: '', email: 'not-an-email', message: 'short' });
    assert.match(result.errors.orderNumber, /order number/i);
    assert.match(result.errors.email, /valid email/i);
    assert.match(result.errors.message, /at least 10/i);
});

test('plain text cleaning removes markup and subject line breaks', () => {
    assert.equal(cleanText('<b>Hello</b>\u0000', 20), 'Hello');
    const result = validateEnquiry({ ...validSubmission, subject: 'Support\r\nBcc: someone@example.com' });
    assert.equal(result.enquiry.subject, 'Support Bcc: someone@example.com');
});
