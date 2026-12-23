import test from 'node:test';
import assert from 'node:assert/strict';
import {
    classifyDarajaResult,
    interpretStkQueryResponse,
    normalizeDarajaResultCode,
    normalizeManualMpesaReference,
    readStkCallback,
    validateStkPushResponse,
} from '../../src/lib/mpesa/contract.js';

const checkoutRequestId = 'ws_CO_20180713_12345678901234567890';
const merchantRequestId = '29115-34620561-1';

test('STK acceptance requires ResponseCode 0 and both request IDs', () => {
    assert.deepEqual(validateStkPushResponse({
        ResponseCode: '0',
        MerchantRequestID: merchantRequestId,
        CheckoutRequestID: checkoutRequestId,
    }), {
        merchantRequestId,
        checkoutRequestId,
        responseCode: '0',
        responseDescription: 'Request accepted. Awaiting customer payment.',
        customerMessage: 'Payment request sent. Enter your M-Pesa PIN, then wait for confirmation.',
    });
    assert.throws(() => validateStkPushResponse({ ResponseCode: '0' }), /tracking IDs/);
    assert.throws(() => validateStkPushResponse({ CheckoutRequestID: checkoutRequestId, MerchantRequestID: merchantRequestId }), /did not accept/);
    assert.throws(() => validateStkPushResponse({ ResponseCode: '1', ResponseDescription: 'Rejected' }), /Rejected/);
});

test('STK Query distinguishes success, rejection, cancellation, timeout and pending', () => {
    assert.equal(interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: checkoutRequestId, MerchantRequestID: merchantRequestId, ResultCode: '0', Amount: 1500 }, checkoutRequestId, merchantRequestId).status, 'successful');
    assert.equal(interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: checkoutRequestId, ResultCode: '1032' }, checkoutRequestId).status, 'cancelled');
    assert.equal(interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: checkoutRequestId, ResultCode: '1037' }, checkoutRequestId).status, 'timeout');
    assert.equal(interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: checkoutRequestId, ResultCode: '1' }, checkoutRequestId).status, 'failed');
    assert.equal(interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: checkoutRequestId, ResultCode: 'null' }, checkoutRequestId).status, 'pending');
    assert.throws(() => interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: 'other_checkout_123', ResultCode: '0' }, checkoutRequestId), /does not match/);
    assert.throws(() => interpretStkQueryResponse({ ResponseCode: '0', CheckoutRequestID: checkoutRequestId, ResultCode: '0', Amount: 'NaN' }, checkoutRequestId), /invalid transaction amount/);
});

test('callback requires exact request identifiers and an explicit numeric result code', () => {
    const parsed = readStkCallback({
        Body: {
            stkCallback: {
                CheckoutRequestID: checkoutRequestId,
                MerchantRequestID: merchantRequestId,
                ResultCode: 0,
                CallbackMetadata: {
                    Item: [
                        { Name: 'Amount', Value: 1500 },
                        { Name: 'MpesaReceiptNumber', Value: 'qk12ab34cd' },
                        { Name: 'PhoneNumber', Value: 254712345678 },
                        { Name: 'TransactionDate', Value: 20261220130500 },
                    ]
                },
            }
        }
    });
    assert.equal(parsed.resultCode, '0');
    assert.equal(parsed.receipt, 'QK12AB34CD');
    assert.equal(parsed.amount, 1500);
    assert.equal(parsed.phone, '254712345678');
    assert.equal(parsed.transactionDate, '20261220130500');
    assert.throws(() => readStkCallback({ CheckoutRequestID: checkoutRequestId }), /result code/);
    assert.throws(() => readStkCallback({ CheckoutRequestID: checkoutRequestId, ResultCode: 'success' }), /result code/);
});

test('M-Pesa customer references are normalized and bounded', () => {
    assert.equal(normalizeManualMpesaReference(' qk12ab34cd '), 'QK12AB34CD');
    assert.throws(() => normalizeManualMpesaReference('123'), /8–12 character/);
    assert.throws(() => normalizeManualMpesaReference('ABC DEF123'), /8–12 character/);
    assert.throws(() => normalizeManualMpesaReference('QK12AB34CD999'), /8–12 character/);
});

test('result codes never default to successful when missing or malformed', () => {
    assert.equal(normalizeDarajaResultCode(undefined), null);
    assert.equal(normalizeDarajaResultCode('null'), null);
    assert.equal(normalizeDarajaResultCode('unknown'), null);
    assert.equal(classifyDarajaResult(null), 'pending');
    assert.equal(classifyDarajaResult(0), 'successful');
    assert.equal(classifyDarajaResult(1032), 'cancelled');
});
