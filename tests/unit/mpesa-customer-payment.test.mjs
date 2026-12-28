import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CUSTOMER_PAYMENT_POLL_LIMIT_MS,
    getCustomerPaymentMessage,
    getManualVerificationMessage,
    getPaymentPollDelay,
    hasPaymentPollingExpired,
} from '../../src/lib/mpesa/customer-payment.js';

test('customer feedback uses the approved M-Pesa state copy', () => {
    assert.deepEqual(getCustomerPaymentMessage('pending'), {
        title: 'Complete Your Payment',
        message: 'Your M-Pesa payment request has been sent to your phone. Enter your M-Pesa PIN to complete the payment.',
    });
    assert.deepEqual(getCustomerPaymentMessage('processing'), {
        title: 'Payment Processing',
        message: "We're securely checking your payment. Please wait while we confirm your transaction.",
    });
    assert.deepEqual(getCustomerPaymentMessage('successful'), {
        title: 'Payment Successful!',
        message: 'Your payment has been received and verified. Your order has been confirmed successfully.',
    });
    assert.deepEqual(getCustomerPaymentMessage('cancelled'), {
        title: 'Payment Cancelled',
        message: "You cancelled the M-Pesa payment request. You can try again whenever you're ready.",
    });
    assert.equal(getCustomerPaymentMessage('no_response').title, 'Payment Confirmation Pending');
});

test('polling uses bounded backoff and expiry is not a payment failure', () => {
    assert.deepEqual([1, 2, 3, 4, 5].map(getPaymentPollDelay), [5000, 10000, 15000, 30000, 30000]);
    const startedAt = new Date('2026-12-23T12:00:00.000Z');
    assert.equal(hasPaymentPollingExpired(startedAt, startedAt.getTime() + CUSTOMER_PAYMENT_POLL_LIMIT_MS - 1), false);
    assert.equal(hasPaymentPollingExpired(startedAt, startedAt.getTime() + CUSTOMER_PAYMENT_POLL_LIMIT_MS), true);
    assert.equal(getCustomerPaymentMessage('confirmation_pending').title, 'Payment Confirmation Pending');
});

test('manual reference outcomes are customer-safe and do not claim automatic verification', () => {
    assert.equal(getManualVerificationMessage('INVALID_REFERENCE'), 'The reference number entered appears invalid. Please check your M-Pesa confirmation message.');
    assert.equal(getManualVerificationMessage('NOT_FOUND'), "We couldn't find a matching transaction. Please check your M-Pesa receipt number and try again.");
    assert.equal(getManualVerificationMessage('ALREADY_USED'), 'This transaction has already been associated with an order.');
    assert.equal(getManualVerificationMessage('TEMPORARY_FAILURE'), "We're temporarily unable to verify your payment. Please try again later or contact customer support.");
    assert.doesNotMatch(getManualVerificationMessage('TEMPORARY_FAILURE'), /Safaricom|Daraja|database|stack|exception/i);
});
