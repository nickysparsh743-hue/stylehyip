import 'server-only';

import { getMpesaConfig } from './config';
import { normalizeKenyanPhoneNumber } from './phone';
import { getMpesaAccessToken } from './auth';
import { interpretStkQueryResponse, MpesaResponseError, validateStkPushResponse } from './contract';

export function getMpesaTimestamp(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return `${year}${month}${day}${hours}${minutes}${seconds}`;
}

export function generateMpesaPassword(shortCode, passkey, timestamp) {
    return Buffer.from(`${shortCode}${passkey}${timestamp}`).toString('base64');
}

export async function initiateMpesaStkPush({
    orderId,
    amount,
    phoneNumber,
    accountReference,
    transactionDesc,
}) {
    if (!orderId) {
        throw new Error('Order ID is required for M-Pesa STK Push.');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        throw new Error('Payment amount must be greater than zero.');
    }

    let config;
    let normalizedPhone;
    let timestamp;
    let password;
    let token;
    try {
        config = getMpesaConfig();
        normalizedPhone = normalizeKenyanPhoneNumber(phoneNumber);
        timestamp = getMpesaTimestamp();
        password = generateMpesaPassword(config.businessShortCode, config.passkey, timestamp);
        token = await getMpesaAccessToken();
    } catch (error) {
        throw new MpesaResponseError(error.message || 'M-Pesa could not be prepared.', { definitive: true });
    }
    const reference = accountReference || `ORDER-${String(orderId).slice(0, 8).toUpperCase()}`;
    const description = transactionDesc || `Order ${reference} payment`;

    let response;
    try {
        response = await fetch(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            // This timeout bounds Daraja initiation only; Safaricom controls the phone prompt expiry.
            signal: AbortSignal.timeout(20000),
            body: JSON.stringify({
                BusinessShortCode: config.businessShortCode,
                Password: password,
                Timestamp: timestamp,
                TransactionType: 'CustomerPayBillOnline',
                Amount: Math.round(numericAmount),
                PartyA: normalizedPhone,
                PartyB: config.businessShortCode,
                PhoneNumber: normalizedPhone,
                CallBackURL: config.callbackUrl,
                AccountReference: reference,
                TransactionDesc: description,
            }),
        });
    } catch (error) {
        throw new MpesaResponseError('Safaricom did not respond before the request timed out. Check payment status before trying again.');
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        throw new MpesaResponseError(
            payload?.errorMessage || payload?.ResponseDescription || 'Safaricom did not confirm whether it accepted the payment request.',
            { definitive: (response.status >= 400 && response.status < 500) || (payload?.ResponseCode !== undefined && String(payload.ResponseCode) !== '0') },
        );
    }

    return validateStkPushResponse(payload);
}

export async function queryMpesaStkStatus({ checkoutRequestId, merchantRequestId = null }) {
    if (!checkoutRequestId) throw new Error('Checkout request ID is required to reconcile an M-Pesa payment.');
    const config = getMpesaConfig();
    const timestamp = getMpesaTimestamp();
    const password = generateMpesaPassword(config.businessShortCode, config.passkey, timestamp);
    const token = await getMpesaAccessToken();

    let response;
    try {
        response = await fetch(`${config.baseUrl}/mpesa/stkpushquery/v1/query`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
                BusinessShortCode: config.businessShortCode,
                Password: password,
                Timestamp: timestamp,
                CheckoutRequestID: checkoutRequestId,
            }),
        });
    } catch {
        throw new MpesaResponseError('Safaricom status could not be reached. The payment remains unresolved.');
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        throw new MpesaResponseError(payload?.errorMessage || payload?.ResponseDescription || 'Safaricom could not confirm payment status.');
    }

    return interpretStkQueryResponse(payload, checkoutRequestId, merchantRequestId);
}
