export const CUSTOMER_PAYMENT_POLL_LIMIT_MS = 2 * 60 * 1000;

const PAYMENT_MESSAGES = {
    initiating: {
        title: 'Preparing Your Payment',
        message: 'Preparing your M-Pesa payment request…',
    },
    request_sent: {
        title: 'Request Sent',
        message: 'Check your phone for the M-Pesa payment prompt.',
    },
    awaiting_pin: {
        title: 'Awaiting PIN',
        message: 'Enter your M-Pesa PIN to authorize the payment.',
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
    delayed_confirmation: {
        title: 'Delayed Confirmation',
        message: 'Payment confirmation is taking longer than usual. Please be patient or contact support if the issue persists.',
    },
    failure: {
        title: 'Payment Failed',
        message: 'Unfortunately, your payment could not be processed. Please try again or use a different payment method.',
    },
    verifying: {
        title: 'Verifying Your Payment',
        message: 'We’re confirming your payment securely with Safaricom.',
    },
    delayed: {
        title: 'Confirmation Delayed',
        message: 'Confirmation is taking longer than expected. We’re still checking securely.',
    },
    failed: {
        title: 'Payment Failed',
        message: 'The payment could not be completed. You can try again or contact support.',
    },
    waiting: {
        title: 'Complete Your Payment',
        message: 'Your M-Pesa payment request has been sent to your phone. Enter your M-Pesa PIN to complete the payment.',
    },
};

export function getCustomerPaymentMessage(status) {
    if (status === 'initiating') return PAYMENT_MESSAGES.initiating;
    if (status === 'pending') return PAYMENT_MESSAGES.waiting;
    if (status === 'awaiting_pin') return PAYMENT_MESSAGES.awaiting_pin;
    if (status === 'processing') return PAYMENT_MESSAGES.processing;
    if (status === 'verifying') return PAYMENT_MESSAGES.verifying;
    if (status === 'confirmation_pending') return PAYMENT_MESSAGES.pending;
    if (status === 'successful' || status === 'paid' || status === 'success') return PAYMENT_MESSAGES.successful;
    if (status === 'cancelled') return PAYMENT_MESSAGES.cancelled;
    if (status === 'failed' || status === 'timeout') return PAYMENT_MESSAGES.failed;
    if (status === 'no_response') return PAYMENT_MESSAGES.pending;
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
