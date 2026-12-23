'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { formatCurrency } from '@/lib/store-data';
import { trackEcommerceEvent } from '@/lib/analytics';
import OrderProgress from '@/components/orders/OrderProgress';

export default function PaymentPage() {
    const { orderId } = useParams();
    const router = useRouter();
    const [order, setOrder] = useState(null);
    const [items, setItems] = useState([]);
    const [payerPhone, setPayerPhone] = useState('');
    const [paymentId, setPaymentId] = useState(null);
    const [status, setStatus] = useState('idle');
    const [mpesaReceipt, setMpesaReceipt] = useState('');
    const [error, setError] = useState('');
    const [manualReferenceAllowed, setManualReferenceAllowed] = useState(false);
    const purchaseTracked = useRef(false);

    useEffect(() => {
        if (status !== 'success' || !order || purchaseTracked.current) return;
        purchaseTracked.current = true;
        trackEcommerceEvent('purchase', {
            transaction_id: order.order_reference || order.id,
            currency: 'KES',
            value: Number(order.total || 0),
            items: items.map((item) => ({ item_id: item.product_id, item_name: item.product_name || 'Item', price: Number(item.unit_price || 0), quantity: Number(item.quantity || 1) })),
        });
    }, [status, order, items]);

    useEffect(() => {
        if (!orderId) return;
        let active = true;

        async function loadOrder() {
            try {
                const response = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Unable to load your order.');
                if (!active) return;
                setOrder(data.order);
                setItems(data.items);
                setPayerPhone((current) => current || data.order.phone || '');
                if (data.order.payment_status === 'paid') {
                    setStatus('success');
                    const paidPayment = (data.payments || []).find((payment) => payment.status === 'successful' || payment.status === 'paid');
                    setMpesaReceipt(paidPayment?.mpesa_receipt_number || '');
                } else {
                    const activePayment = (data.payments || []).find((payment) => ['initiating', 'pending', 'no_response'].includes(payment.status));
                    if (activePayment) {
                        setPaymentId(activePayment.id);
                        setStatus(activePayment.status);
                        setManualReferenceAllowed(activePayment.status === 'no_response' && !activePayment.checkout_request_id);
                        setPayerPhone((current) => current || activePayment.payer_phone || activePayment.phone_number || data.order.phone || '');
                    } else if ((data.payments || []).some((payment) => payment.status === 'awaiting_manual_verification')) {
                        setStatus('awaiting_manual_verification');
                    } else if ((data.payments || []).some((payment) => payment.status === 'timeout')) {
                        setStatus('timeout');
                    } else if ((data.payments || []).some((payment) => payment.status === 'cancelled')) {
                        setStatus('cancelled');
                    } else if ((data.payments || []).some((payment) => payment.status === 'failed')) {
                        setStatus('failed');
                    }
                }
            } catch (loadError) {
                if (active) setError(loadError.message);
            }
        }

        loadOrder();
        return () => { active = false; };
    }, [orderId]);

    useEffect(() => {
        if (!['initiating', 'pending', 'no_response', 'awaiting_manual_verification'].includes(status)) return undefined;

        let active = true;
        let timer;

        async function poll() {
            try {
                const query = new URLSearchParams({ orderId });
                if (paymentId) query.set('paymentId', paymentId);
                const response = await fetch(`/api/mpesa/status?${query}`, { cache: 'no-store' });
                const data = await response.json();
                if (!active) return;
                if (!response.ok) throw new Error(data.error || 'Unable to reconcile payment status.');
                if (data.status === 'unknown' && data.final) {
                    setStatus('failed');
                    setManualReferenceAllowed(false);
                    setError('No payment attempt was recorded. It is safe to try again.');
                    return;
                }

                if (data.status === 'paid' || data.status === 'successful') {
                    setStatus('success');
                    setMpesaReceipt(data.mpesaReceiptNumber || '');
                    setOrder((current) => current ? { ...current, status: data.orderStatus || 'confirmed', payment_status: 'paid' } : current);
                    return;
                }
                if (['failed', 'cancelled', 'timeout'].includes(data.status)) {
                    setStatus(data.status);
                    return;
                }
                setStatus(['initiating', 'no_response', 'awaiting_manual_verification'].includes(data.status) ? data.status : 'pending');
                setManualReferenceAllowed(data.manualReferenceAllowed === true);
                setError(data.resultDescription || 'Safaricom has not returned a final result yet.');
                timer = setTimeout(poll, Math.max(5, Number(data.retryAfterSeconds) || (data.status === 'awaiting_manual_verification' ? 30 : 15)) * 1000);
            } catch {
                if (active) timer = setTimeout(poll, 15000);
            }
        }

        poll();
        return () => {
            active = false;
            if (timer) clearTimeout(timer);
        };
    }, [paymentId, status, orderId]);

    const sendPaymentRequest = async (event) => {
        event.preventDefault();
        setError('');
        setStatus('initiating');

        try {
            const response = await fetch('/api/payments/mpesa/stkpush', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId, payerPhone }),
            });
            const data = await response.json();
            if (!response.ok || !data.success) {
                const requestError = new Error(data.error || 'Unable to send the payment request.');
                requestError.paymentId = data.paymentId || null;
                requestError.status = ['failed', 'cancelled', 'timeout'].includes(data.status) ? data.status : 'no_response';
                requestError.manualReferenceAllowed = data.manualReferenceAllowed === true;
                throw requestError;
            }
            setPaymentId(data.paymentId);
            setStatus(data.status === 'initiating' || data.status === 'no_response' ? data.status : 'pending');
            setManualReferenceAllowed(data.manualReferenceAllowed === true);
            setError(data.message || '');
        } catch (paymentError) {
            setError(paymentError.message);
            setPaymentId(paymentError.paymentId || null);
            setStatus(paymentError.status || 'no_response');
            setManualReferenceAllowed(paymentError.manualReferenceAllowed === true);
        }
    };

    if (!order && !error) {
        return <div className="mx-auto max-w-5xl px-4 py-20 text-stone-600">Loading payment details…</div>;
    }

    if (error && !order) {
        return (
            <div className="mx-auto max-w-5xl px-4 py-20">
                <p className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-700">{error}</p>
                <Link href="/checkout" className="mt-6 inline-flex rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Return to checkout</Link>
            </div>
        );
    }

    if (status === 'success') {
        return (
            <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
                <div className="rounded-[2rem] border border-emerald-200 bg-white p-8 shadow-sm">
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Payment successful</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">Payment received successfully</h1>
                    <p className="mt-3 text-stone-600">{['cancelled', 'refunded'].includes(order.status) ? 'A payment was verified after this order was closed. Our team will contact you about the next steps.' : 'Your payment is confirmed and your order is confirmed. We will update you as it moves through fulfillment.'}</p>
                    <div className="mt-6 grid gap-4 rounded-2xl bg-stone-50 p-5 text-sm text-stone-700 sm:grid-cols-2">
                        <p><span className="font-semibold text-stone-900">Order:</span> {order.order_reference}</p>
                        <p><span className="font-semibold text-stone-900">Amount:</span> KES {Number(order.total).toLocaleString('en-KE')}</p>
                        <p><span className="font-semibold text-stone-900">M-Pesa receipt:</span> {mpesaReceipt || 'Confirming'}</p>
                        <p><span className="font-semibold text-stone-900">Status:</span> {order.status === 'confirmed' ? 'Order confirmed' : order.status}</p>
                    </div>
                    <OrderProgress order={order} />
                    <Link href="/products" className="mt-6 inline-flex rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Continue shopping</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="mb-8 flex items-center justify-center gap-3 text-xs font-semibold uppercase tracking-[0.18em]">
                <span className="rounded-full bg-emerald-600 px-4 py-2 text-white">1. Customer details</span>
                <span className="h-px w-8 bg-stone-300" />
                <span className="rounded-full bg-stone-900 px-4 py-2 text-white">2. Payment</span>
                <span className="h-px w-8 bg-stone-300" />
                <span className="rounded-full bg-stone-100 px-4 py-2 text-stone-500">3. Confirmation</span>
            </div>

            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
                <div className="rounded-[1.5rem] border border-stone-200 bg-white p-6 shadow-sm">
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Complete Your Payment</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">Pay securely with M-Pesa</h1>
                    <p className="mt-3 text-sm leading-7 text-stone-600">Your order has been received. Send a payment request to the M-Pesa number you want to use.</p>

                    {status === 'initiating' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sm text-sky-800">
                            <p className="font-semibold">Initiating payment</p>
                            <p className="mt-2">We are contacting Safaricom and recording this request. Please do not start another payment while this is in progress.</p>
                        </div>
                    ) : null}

                    {status === 'pending' ? (
                        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
                            <p className="font-semibold">Awaiting Payment</p>
                            <p className="mt-2">Check the phone shown below, enter your M-Pesa PIN, and wait here for Safaricom confirmation. Do not pay again while this request is unresolved.</p>
                        </div>
                    ) : null}

                    {status === 'no_response' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-orange-200 bg-orange-50 p-5 text-sm text-orange-800">
                            <p className="font-semibold">No response yet — payment not confirmed</p>
                            <p className="mt-2">{manualReferenceAllowed ? 'No Safaricom request ID was recorded, so the request cannot be queried. Do not send another payment. If you paid, submit the receipt below for manual verification.' : 'Safaricom has not returned a final result. We are checking the stored request with Safaricom. Do not retry or submit the same payment again; this state is not proof of failure.'}</p>
                        </div>
                    ) : null}

                    {status === 'awaiting_manual_verification' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-sm text-indigo-800">
                            <p className="font-semibold">Reference awaiting verification</p>
                            <p className="mt-2">Your M-Pesa receipt is a payment claim, not confirmation. An administrator must verify it against merchant records. We will notify you after review.</p>
                        </div>
                    ) : null}

                    {['failed', 'cancelled', 'timeout'].includes(status) ? (
                        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                            <p className="font-semibold">{status === 'cancelled' ? 'Payment Cancelled' : status === 'timeout' ? 'Safaricom Timeout' : 'Payment Failed'}</p>
                            <p className="mt-2">{error || (status === 'timeout' ? 'Safaricom confirmed that this request timed out. You may retry or submit your M-Pesa receipt for manual review.' : 'Safaricom confirmed that this payment did not complete. You may retry or submit your M-Pesa receipt for manual review.')}</p>
                        </div>
                    ) : null}

                    {order.payment_status !== 'paid' && ['idle', 'failed', 'cancelled', 'timeout'].includes(status) ? (
                        <form onSubmit={sendPaymentRequest} className="mt-8 space-y-4">
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-stone-800">Enter the M-Pesa number you want to pay with</label>
                                <input required disabled={status === 'pending' || status === 'initiating'} value={payerPhone} onChange={(event) => setPayerPhone(event.target.value)} className="w-full rounded-2xl border border-stone-300 px-4 py-3 outline-none focus:border-stone-900 disabled:bg-stone-100" placeholder="0712345678" />
                            </div>
                            <button type="submit" disabled={status === 'pending' || status === 'initiating'} className="w-full rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition disabled:opacity-60">
                                {status === 'failed' || status === 'cancelled' || status === 'timeout' ? 'Retry with STK Push' : 'Send Payment Request'}
                            </button>
                        </form>
                    ) : null}

                    {order.payment_status !== 'paid' && (['idle', 'failed', 'cancelled', 'timeout'].includes(status) || (status === 'no_response' && manualReferenceAllowed)) ? (
                        <form onSubmit={async (event) => {
                            event.preventDefault();
                            setError('');
                            try {
                                const response = await fetch(`/api/orders/${orderId}/manual-payment`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ reference: event.currentTarget.reference.value, amount: order.total, phone: payerPhone }),
                                });
                                const result = await response.json();
                                if (!response.ok) throw new Error(result.error || 'Unable to submit your M-Pesa reference.');
                                setStatus('awaiting_manual_verification');
                                setPaymentId(result.paymentId);
                            } catch (submitError) {
                                setError(submitError.message);
                            }
                        }} className="mt-6 space-y-3 rounded-2xl border border-stone-200 p-4">
                            <p className="font-semibold text-stone-800">Already paid? Submit your M-Pesa receipt</p>
                            <p className="text-sm text-stone-600">This does not mark your order as paid. We will verify the receipt against merchant records before confirming.</p>
                            <label className="block text-sm font-medium text-stone-700" htmlFor="manual-mpesa-reference">M-Pesa receipt code</label>
                            <input id="manual-mpesa-reference" name="reference" required minLength={8} maxLength={12} pattern="[A-Za-z0-9]{8,12}" className="w-full rounded-xl border border-stone-300 px-4 py-3 uppercase" placeholder="e.g. QK12AB34CD" />
                            <button type="submit" className="w-full rounded-full border border-stone-400 px-5 py-3 text-sm font-semibold text-stone-800">Submit for verification</button>
                        </form>
                    ) : null}
                    {error && ['idle', 'failed', 'cancelled', 'timeout'].includes(status) ? <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p> : null}
                </div>

                <aside className="rounded-[1.5rem] border border-stone-200 bg-stone-900 p-6 text-white shadow-sm">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-400">Order {order.order_reference}</p>
                    <h2 className="mt-2 text-xl font-semibold">Order summary</h2>
                    <div className="mt-6 space-y-3">
                        {items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between text-sm text-stone-300">
                                <span>{item.product_name || 'Item'} × {item.quantity}</span>
                                <span>{formatCurrency(item.subtotal || item.unit_price * item.quantity)}</span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-white/20 pt-4 text-base font-semibold">
                        <span>Total payable</span><span>{formatCurrency(order.total)}</span>
                    </div>
                    <div className="mt-6 rounded-2xl bg-white/10 p-4 text-sm leading-7 text-stone-300">
                        <p><span className="font-semibold text-white">Customer:</span> {order.customer_name}</p>
                        <p><span className="font-semibold text-white">Contact:</span> {order.phone}</p>
                        <p><span className="font-semibold text-white">Address:</span> {order.delivery_address}</p>
                    </div>
                </aside>
            </div>
            <OrderProgress order={order} />
        </div>
    );
}
