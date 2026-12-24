export const CUSTOMER_PAYMENT_POLL_LIMIT_MS = 2 * 60 * 1000;

const PAYMENT_MESSAGES = {
    waiting: {
        title: 'Complete Your Payment',
        message: 'Your M-Pesa payment request has been sent to your phone. Enter your M-Pesa PIN to complete the payment.',
    },
    processing: {
        title: 'Payment Processing',
        message: "We're securely checking your payment. Please wait while we confirm your transaction.",
    },
    successful: {
        title: 'Payment Successful!',
        message: 'Your payment has been received and verified. Your order has been confirmed successfully.',
    },
    cancelled: {
        title: 'Payment Cancelled',
        message: 'You cancelled the M-Pesa payment request. You can try again whenever you\'re ready.',
    },
    pending: {
        title: 'Payment Confirmation Pending',
        message: "We haven't received payment confirmation yet. If you completed the payment, you can verify it using your M-Pesa transaction reference.",
    },
};

export function getCustomerPaymentMessage(status) {
    if (['initiating', 'pending'].includes(status)) return PAYMENT_MESSAGES.waiting;
    if (status === 'processing') return PAYMENT_MESSAGES.processing;
    if (status === 'successful' || status === 'paid' || status === 'success') return PAYMENT_MESSAGES.successful;
    if (status === 'cancelled') return PAYMENT_MESSAGES.cancelled;
    return PAYMENT_MESSAGES.pending;
}

export function getPaymentPollDelay(attempt) {
    const delays = [5000, 10000, 15000, 30000];
    return delays[Math.min(Math.max(Number(attempt) - 1, 0), delays.length - 1)];
}

export function hasPaymentPollingExpired(startedAt, now = Date.now()) {
    const start = new Date(startedAt).getTime();
    return Number.isFinite(start) && now - start >= CUSTOMER_PAYMENT_POLL_LIMIT_MS;
}

export function getManualVerificationMessage(code) {
    const messages = {
        INVALID_REFERENCE: 'The reference number entered appears invalid. Please check your M-Pesa confirmation message.',
        NOT_FOUND: "We couldn't find a matching transaction. Please check your M-Pesa receipt number and try again.",
        ALREADY_USED: 'This transaction has already been associated with an order.',
        TEMPORARY_FAILURE: "We're temporarily unable to verify your payment. Please try again later or contact customer support.",
    };
    return messages[code] || messages.TEMPORARY_FAILURE;
}
