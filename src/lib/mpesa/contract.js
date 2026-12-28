const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,120}$/;
const MANUAL_REFERENCE_PATTERN = /^[A-Za-z0-9]{8,12}$/;
const FINAL_PAYMENT_STATES = new Set(['successful', 'paid', 'failed', 'cancelled', 'timeout', 'refunded']);

export function isFinalPaymentStatus(status) {
    return FINAL_PAYMENT_STATES.has(String(status || '').toLowerCase());
}

export class MpesaResponseError extends Error {
    constructor(message, { definitive = false } = {}) {
        super(message);
        this.name = 'MpesaResponseError';
        this.definitive = definitive;
    }
}

export function validateStkPushResponse(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new MpesaResponseError('Safaricom returned an invalid STK Push response.');
    }

    if (String(payload.ResponseCode ?? '') !== '0') {
        throw new MpesaResponseError(
            payload.ResponseDescription || payload.errorMessage || 'Safaricom did not accept the STK Push request.',
            { definitive: payload.ResponseCode !== undefined && payload.ResponseCode !== null },
        );
    }

    if (!REQUEST_ID_PATTERN.test(String(payload.CheckoutRequestID || ''))
        || !REQUEST_ID_PATTERN.test(String(payload.MerchantRequestID || ''))) {
        throw new MpesaResponseError('Safaricom accepted the request but omitted payment tracking IDs.');
    }

    return {
        merchantRequestId: payload.MerchantRequestID,
        checkoutRequestId: payload.CheckoutRequestID,
        responseCode: '0',
        responseDescription: payload.ResponseDescription || 'Request accepted. Awaiting customer payment.',
        customerMessage: payload.CustomerMessage || 'Payment request sent. Enter your M-Pesa PIN, then wait for confirmation.',
    };
}

export function normalizeDarajaResultCode(value) {
    if (value === undefined || value === null || String(value).trim() === '' || ['null', 'nil'].includes(String(value).trim().toLowerCase())) {
        return null;
    }
    const text = String(value).trim();
    return /^\d+$/.test(text) ? text : null;
}

export function classifyDarajaResult(resultCode) {
    const code = normalizeDarajaResultCode(resultCode);
    if (code === null) return 'pending';
    if (code === '0') return 'successful';
    if (code === '1032') return 'cancelled';
    if (code === '1037') return 'timeout';
    return 'failed';
}

export function readStkCallback(payload) {
    const callback = payload?.Body?.stkCallback || payload?.stkCallback || payload;
    if (!callback || typeof callback !== 'object' || Array.isArray(callback)) {
        throw new Error('Invalid M-Pesa callback payload.');
    }
    const checkoutRequestId = String(callback.CheckoutRequestID || callback.checkoutRequestId || '');
    const merchantRequestId = String(callback.MerchantRequestID || callback.merchantRequestId || '');
    const resultCode = normalizeDarajaResultCode(callback.ResultCode ?? callback.resultCode);
    if (!REQUEST_ID_PATTERN.test(checkoutRequestId) || !resultCode) {
        throw new Error('M-Pesa callback is missing a valid checkout request ID or result code.');
    }
    if (merchantRequestId && !REQUEST_ID_PATTERN.test(merchantRequestId)) {
        throw new Error('M-Pesa callback has an invalid merchant request ID.');
    }

    const items = callback.CallbackMetadata?.Item || callback.callbackMetadata?.item || [];
    const metadata = {};
    for (const item of items) {
        const name = item?.Name ?? item?.name;
        if (!name) continue;
        metadata[name] = item?.Value ?? item?.value ?? null;
    }

    return {
        checkoutRequestId,
        merchantRequestId: merchantRequestId || null,
        resultCode,
        resultDescription: String(callback.ResultDesc || callback.resultDescription || ''),
        amount: metadata.Amount === undefined || metadata.Amount === null ? null : Number(metadata.Amount),
        receipt: metadata.MpesaReceiptNumber ? String(metadata.MpesaReceiptNumber).trim().toUpperCase() : null,
        phone: metadata.PhoneNumber === undefined || metadata.PhoneNumber === null ? null : String(metadata.PhoneNumber),
        transactionDate: metadata.TransactionDate === undefined || metadata.TransactionDate === null ? null : String(metadata.TransactionDate),
    };
}

export function normalizeManualMpesaReference(value) {
    const reference = String(value || '').trim().toUpperCase();
    if (!MANUAL_REFERENCE_PATTERN.test(reference)) {
        throw new Error('Enter a valid 8–12 character M-Pesa receipt code using letters and numbers.');
    }
    return reference;
}

export function interpretStkQueryResponse(payload, expectedCheckoutRequestId, expectedMerchantRequestId = null) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new MpesaResponseError('Safaricom returned an invalid STK Query response.');
    }
    if (String(payload.ResponseCode ?? '') !== '0') {
        throw new MpesaResponseError(
            payload.ResponseDescription || payload.errorMessage || 'Safaricom did not accept the STK Query request.',
        );
    }
    if (String(payload.CheckoutRequestID || '') !== expectedCheckoutRequestId) {
        throw new MpesaResponseError('Safaricom STK Query response does not match the stored checkout request.');
    }
    if (expectedMerchantRequestId && String(payload.MerchantRequestID || '') !== expectedMerchantRequestId) {
        throw new MpesaResponseError('Safaricom STK Query response does not match the stored merchant request.');
    }

    const resultCode = normalizeDarajaResultCode(payload.ResultCode);
    const amountValue = payload.Amount ?? payload.CallbackMetadata?.Amount ?? null;
    const amount = amountValue === null || amountValue === undefined ? null : Number(amountValue);
    if (amount !== null && (!Number.isInteger(amount) || amount <= 0)) {
        throw new MpesaResponseError('Safaricom returned an invalid transaction amount.');
    }

    return {
        status: classifyDarajaResult(resultCode),
        resultCode,
        resultDescription: String(payload.ResultDesc || payload.ResponseDescription || ''),
        amount,
        receipt: payload.MpesaReceiptNumber ? String(payload.MpesaReceiptNumber).trim().toUpperCase() : null,
        phone: payload.PhoneNumber ? String(payload.PhoneNumber) : null,
        transactionDate: payload.TransactionDate ? String(payload.TransactionDate) : null,
        checkoutRequestId: expectedCheckoutRequestId,
        merchantRequestId: payload.MerchantRequestID || expectedMerchantRequestId,
    };
}
