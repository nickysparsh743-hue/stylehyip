import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcilePayment } from '../../src/lib/mpesa/status.js';

const initialPayment = () => ({
    id: 'a7c84357-27d7-4ee7-bdfa-109eaf4ea171',
    order_id: 'fc2caa3a-b827-4437-89ae-36fbc93b6fd7',
    status: 'pending',
    amount: 1000,
    checkout_request_id: 'ws_CO_20180713_12345678901234567890',
    merchant_request_id: '29115-34620561-1',
    payer_phone: '254712345678',
    created_at: new Date().toISOString(),
});

function fakeDatabase({ payment = initialPayment(), order = null, claim = true } = {}) {
    const state = {
        payment,
        order: order || { id: payment.order_id, status: 'pending_payment', payment_status: 'pending', total: payment.amount },
        claim,
        completeCalls: 0,
    };
    const supabase = {
        from(table) {
            const filters = {};
            const query = {
                select() { return this; },
                eq(key, value) { filters[key] = value; return this; },
                order() { return this; },
                limit() { return this; },
                async maybeSingle() {
                    const row = table === 'payments' ? state.payment : state.order;
                    if (!row || Object.entries(filters).some(([key, value]) => row[key] !== value)) return { data: null, error: null };
                    return { data: { ...row }, error: null };
                },
            };
            return query;
        },
        async rpc(name, args) {
            if (name === 'claim_mpesa_status_query') return { data: state.claim, error: null };
            if (name === 'record_mpesa_query_pending') {
                state.payment.status = 'pending';
                state.payment.result_code = null;
                return { data: true, error: null };
            }
            if (name === 'complete_mpesa_payment_attempt') {
                state.completeCalls += 1;
                const status = args.p_result_code === '0' ? 'successful' : args.p_result_code === '1032' ? 'cancelled' : args.p_result_code === '1037' ? 'timeout' : 'failed';
                state.payment.status = status;
                state.payment.result_code = args.p_result_code;
                state.payment.mpesa_receipt_number = args.p_receipt;
                state.payment.phone_number = args.p_phone;
                state.payment.transaction_date = args.p_transaction_date;
                if (status === 'successful') {
                    state.order.payment_status = 'paid';
                    state.order.status = 'confirmed';
                } else if (status !== 'timeout') {
                    state.order.payment_status = status === 'cancelled' ? 'unpaid' : 'failed';
                } else {
                    state.order.payment_status = 'unpaid';
                }
                return { data: { status }, error: null };
            }
            if (name === 'finish_mpesa_initiation') {
                state.payment.status = args.p_definitive_failure ? 'failed' : 'no_response';
                state.order.payment_status = args.p_definitive_failure ? 'failed' : 'pending';
                return { data: state.payment.status, error: null };
            }
            assert.fail(`unexpected RPC ${name}`);
        },
    };
    return { state, supabase };
}

const queryResult = (resultCode, overrides = {}) => ({
    status: resultCode === '0' ? 'successful' : resultCode === '1032' ? 'cancelled' : resultCode === '1037' ? 'timeout' : resultCode === null ? 'pending' : 'failed',
    resultCode,
    resultDescription: 'Daraja result',
    amount: resultCode === '0' ? 1000 : null,
    receipt: resultCode === '0' ? 'QK12AB34CD' : null,
    phone: '254712345678',
    transactionDate: '20261220130500',
    checkoutRequestId: 'ws_CO_20180713_12345678901234567890',
    merchantRequestId: '29115-34620561-1',
    ...overrides,
});

async function run(result, options = {}) {
    const { state, supabase } = fakeDatabase(options);
    const calls = { query: 0 };
    const response = await reconcilePayment({ paymentId: state.payment.id, orderId: state.order.id, callback: options.callback || null }, {
        supabase,
        async queryMpesaStkStatus() { calls.query += 1; if (result instanceof Error) throw result; return result; },
    });
    return { response, state, calls };
}

test('verified successful query settles once and stores Safaricom metadata', async () => {
    const { response, state, calls } = await run(queryResult('0'));
    assert.equal(response.status, 'successful');
    assert.equal(response.final, true);
    assert.equal(state.payment.mpesa_receipt_number, 'QK12AB34CD');
    assert.equal(state.payment.transaction_date, '20261220130500');
    assert.equal(state.order.payment_status, 'paid');
    assert.equal(state.order.status, 'confirmed');
    assert.equal(calls.query, 1);
    assert.equal(state.completeCalls, 1);
});

test('rejected transaction becomes failed and permits later retry', async () => {
    const { response, state } = await run(queryResult('1'));
    assert.equal(response.status, 'failed');
    assert.equal(response.final, true);
    assert.equal(state.order.payment_status, 'failed');
});

test('customer cancellation and Safaricom timeout remain distinct final states', async () => {
    const cancelled = await run(queryResult('1032'));
    assert.equal(cancelled.response.status, 'cancelled');
    assert.equal(cancelled.state.order.payment_status, 'unpaid');
    const timeout = await run(queryResult('1037'));
    assert.equal(timeout.response.status, 'timeout');
    assert.equal(timeout.state.order.payment_status, 'unpaid');
});

test('Safaricom pending result and delayed callback are not treated as failure', async () => {
    const { response, state } = await run(queryResult(null));
    assert.equal(response.status, 'pending');
    assert.equal(response.final, false);
    assert.equal(state.payment.status, 'pending');
    assert.equal(state.order.payment_status, 'pending');
    assert.equal(state.completeCalls, 0);
});

test('missing/unreachable Safaricom result becomes no-response and does not permit a duplicate push', async () => {
    const { response, state } = await run(new Error('network timeout'));
    assert.equal(response.status, 'no_response');
    assert.equal(response.final, false);
    assert.equal(response.manualReferenceAllowed, false);
    assert.equal(state.payment.status, 'no_response');
    assert.equal(state.order.payment_status, 'pending');
});

test('rate-limited poll does not call Daraja or settle the attempt', async () => {
    const { response, state, calls } = await run(queryResult('0'), { claim: false });
    assert.equal(response.status, 'pending');
    assert.equal(response.final, false);
    assert.equal(calls.query, 0);
    assert.equal(state.completeCalls, 0);
});

test('a callback can reconcile a late success after an earlier unsuccessful callback', async () => {
    const payment = { ...initialPayment(), status: 'failed' };
    const { response, state } = await run(queryResult('0'), { payment, callback: {} });
    assert.equal(response.status, 'successful');
    assert.equal(state.order.payment_status, 'paid');
});

test('a successful query missing amount or receipt remains unresolved and does not settle', async () => {
    const { response, state } = await run(queryResult('0', { amount: null, receipt: null }));
    assert.equal(response.status, 'no_response');
    assert.equal(response.final, false);
    assert.equal(response.manualReferenceAllowed, true);
    assert.equal(state.payment.status, 'no_response');
    assert.equal(state.order.payment_status, 'pending');
    assert.equal(state.completeCalls, 0);
});

test('successful callback metadata supplies the receipt and amount when STK Query omits them', async () => {
    const callback = {
        Body: {
            stkCallback: {
                CheckoutRequestID: initialPayment().checkout_request_id,
                ResultCode: 0,
                CallbackMetadata: {
                    Item: [
                        { Name: 'Amount', Value: 1000 },
                        { Name: 'MpesaReceiptNumber', Value: 'QK12AB34CD' },
                        { Name: 'TransactionDate', Value: '20261220130500' },
                    ]
                },
            },
        },
    };
    const { response, state } = await run(queryResult('0', { amount: null, receipt: null }), { callback });
    assert.equal(response.status, 'successful');
    assert.equal(state.order.payment_status, 'paid');
    assert.equal(state.payment.mpesa_receipt_number, 'QK12AB34CD');
    assert.equal(state.completeCalls, 1);
});
