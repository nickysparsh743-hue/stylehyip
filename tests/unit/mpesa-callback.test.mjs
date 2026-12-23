import test from 'node:test';
import assert from 'node:assert/strict';
import { processMpesaCallback } from '../../src/lib/mpesa/callback.js';

const callback = (overrides = {}) => ({
    Body: {
        stkCallback: {
            CheckoutRequestID: 'ws_CO_20180713_12345678901234567890',
            MerchantRequestID: '29115-34620561-1',
            ResultCode: 0,
            ResultDesc: 'Success',
            CallbackMetadata: { Item: [{ Name: 'Amount', Value: 500 }] },
            ...overrides,
        }
    },
});

function supabaseWithPayment(payment) {
    return {
        from(table) {
            assert.equal(table, 'payments');
            const filters = {};
            const query = {
                select() { return this; },
                eq(key, value) { filters[key] = value; return this; },
                async maybeSingle() {
                    const matches = payment
                        && payment.checkout_request_id === filters.checkout_request_id;
                    return { data: matches ? payment : null, error: null };
                },
            };
            return query;
        },
    };
}

const payment = {
    id: 'a7c84357-27d7-4ee7-bdfa-109eaf4ea171',
    order_id: 'fc2caa3a-b827-4437-89ae-36fbc93b6fd7',
    status: 'pending',
    checkout_request_id: 'ws_CO_20180713_12345678901234567890',
    merchant_request_id: '29115-34620561-1',
};

test('callback matches the stored CheckoutRequestID and invokes server reconciliation', async () => {
    let reconcileInput;
    const result = await processMpesaCallback(callback(), {
        supabase: supabaseWithPayment(payment),
        async reconcilePayment(input) {
            reconcileInput = input;
            return { status: 'pending', final: false };
        },
    });
    assert.equal(result.acknowledged, true);
    assert.equal(result.status, 'pending');
    assert.equal(result.reconciliationPending, true);
    assert.equal(reconcileInput.paymentId, payment.id);
    assert.equal(reconcileInput.orderId, payment.order_id);
});

test('duplicate successful callbacks do not invoke settlement a second time', async () => {
    let reconciled = false;
    const result = await processMpesaCallback(callback(), {
        supabase: supabaseWithPayment({ ...payment, status: 'successful' }),
        async reconcilePayment() { reconciled = true; },
    });
    assert.equal(result.duplicate, true);
    assert.equal(result.status, 'successful');
    assert.equal(reconciled, false);
});

test('callback with a mismatched MerchantRequestID is rejected', async () => {
    await assert.rejects(() => processMpesaCallback(callback({ MerchantRequestID: 'different-merchant-123' }), {
        supabase: supabaseWithPayment(payment),
        async reconcilePayment() { assert.fail('mismatched callback must not reconcile'); },
    }), /does not match/);
});

test('unknown callbacks are not associated with arbitrary payments', async () => {
    const result = await processMpesaCallback(callback(), {
        supabase: supabaseWithPayment(null),
        async reconcilePayment() { assert.fail('unknown callback must not settle'); },
    });
    assert.equal(result.acknowledged, false);
    assert.equal(result.reason, 'unknown_checkout_request_id');
});

test('callbacks without an explicit ResultCode are rejected instead of treated as success', async () => {
    await assert.rejects(() => processMpesaCallback(callback({ ResultCode: undefined }), {
        supabase: supabaseWithPayment(payment),
    }), /result code/);
});
