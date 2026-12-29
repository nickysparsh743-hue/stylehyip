import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const statusRoute = await readFile(new URL('../../src/app/api/mpesa/status/route.js', import.meta.url), 'utf8');
const stkRoute = await readFile(new URL('../../src/app/api/payments/mpesa/stkpush/route.js', import.meta.url), 'utf8');
const orderRoute = await readFile(new URL('../../src/app/api/orders/[orderId]/route.js', import.meta.url), 'utf8');
const verificationRoute = await readFile(new URL('../../src/app/api/orders/[orderId]/manual-payment/route.js', import.meta.url), 'utf8');

test('customer status response omits internal Safaricom and payment identifiers', () => {
    const response = statusRoute.slice(statusRoute.indexOf('return NextResponse.json({\n            success: true,'));
    assert.doesNotMatch(response, /paymentId:|checkoutRequestId:|merchantRequestId:|resultCode:|resultDescription:/);
    assert.doesNotMatch(statusRoute, /searchParams\.get\('paymentId'\)/);
    assert.match(statusRoute, /temporarily unable to check your payment/);
});

test('customer STK initiation response never returns request IDs or internal payment IDs', () => {
    const responseBodies = [...stkRoute.matchAll(/return\s+NextResponse\.json\(([^;]+?);/g)]
        .map((match) => match[1])
        .join('\n');
    assert.doesNotMatch(responseBodies, /paymentId:|checkoutRequestId:|merchantRequestId:/);
    assert.match(stkRoute, /Your M-Pesa payment request has been sent to your phone/);
    assert.match(stkRoute, /temporarily unable to start M-Pesa payment/);
});

test('customer order detail projection excludes reconciliation diagnostics', () => {
    const paymentProjection = orderRoute.match(/from\('payments'\)\.select\('([^']+)'\)/)?.[1] || '';
    assert.match(paymentProjection, /mpesa_receipt_number/);
    assert.doesNotMatch(paymentProjection, /(^|,)id(,|$)|checkout_request_id|merchant_request_id|result_code|result_description/);
    const responseProjection = orderRoute.slice(orderRoute.indexOf('const customerPayments ='), orderRoute.indexOf('const customerOrder ='));
    assert.doesNotMatch(responseProjection, /payment\.id|checkout_request_id|merchant_request_id|result_code|result_description/);
    assert.doesNotMatch(orderRoute.slice(orderRoute.indexOf('const customerOrder ='), orderRoute.indexOf('return NextResponse.json')), /access_token|internal_admin_note|idempotency_key/);
});

test('manual reference endpoint uses generic failures and no longer trusts client-supplied amount', () => {
    assert.match(verificationRoute, /p_amount: Number\(order\.total\)/);
    assert.doesNotMatch(verificationRoute, /p_amount: amount/);
    assert.match(verificationRoute, /INVALID_REFERENCE/);
    assert.match(verificationRoute, /ALREADY_USED/);
    assert.match(verificationRoute, /TEMPORARY_FAILURE/);
    assert.doesNotMatch(verificationRoute, /paymentId: data\.paymentId/);
});
