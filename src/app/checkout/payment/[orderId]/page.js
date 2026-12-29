'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatCurrency } from '@/lib/store-data';
import { trackEcommerceEvent } from '@/lib/analytics';
import OrderProgress from '@/components/orders/OrderProgress';
import { CUSTOMER_PAYMENT_POLL_LIMIT_MS, getCustomerPaymentMessage, getManualVerificationMessage, getPaymentPollDelay, hasPaymentPollingExpired } from '@/lib/mpesa/customer-payment';

export default function PaymentPage() {
    const { orderId } = useParams();
    const [order, setOrder] = useState(null);
    const [items, setItems] = useState([]);
    const [payerPhone, setPayerPhone] = useState('');
    const [status, setStatus] = useState('idle');
    const [pollingEnabled, setPollingEnabled] = useState(false);
    const [paymentCreatedAt, setPaymentCreatedAt] = useState(null);
    const [isChecking, setIsChecking] = useState(false);
    const [mpesaReceipt, setMpesaReceipt] = useState('');
    const [paymentWasManuallyVerified, setPaymentWasManuallyVerified] = useState(false);
    const [error, setError] = useState('');
    const [manualMessage, setManualMessage] = useState('');
    const [manualReferenceAllowed, setManualReferenceAllowed] = useState(false);
    const purchaseTracked = useRef(false);
    const feedbackState = status === 'pending' && isChecking ? 'processing' : status;
    const paymentMessage = status === 'idle'
        ? { title: 'Pay securely with M-Pesa', message: 'Your order has been received. Send a payment request to the M-Pesa number you want to use.' }
        : getCustomerPaymentMessage(feedbackState);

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
                    setPollingEnabled(false);
                    setStatus('success');
                    const paidPayment = (data.payments || []).find((payment) => payment.status === 'successful' || payment.status === 'paid');
                    setMpesaReceipt(paidPayment?.mpesa_receipt_number || '');
                    setPaymentWasManuallyVerified(Boolean(paidPayment?.manual_reference));
                } else if (data.order.payment_status === 'awaiting_manual_verification') {
                    setPollingEnabled(false);
                    setStatus('awaiting_manual_verification');
                    setManualReferenceAllowed(true);
                } else {
                    const activePayment = (data.payments || []).find((payment) => ['initiating', 'pending', 'no_response'].includes(payment.status));
                    if (activePayment) {
                        setPaymentCreatedAt(activePayment.created_at);
                        const pollingExpired = hasPaymentPollingExpired(activePayment.created_at);
                        setStatus(pollingExpired ? 'confirmation_pending' : activePayment.status);
                        setPollingEnabled(!pollingExpired);
                        setManualReferenceAllowed(activePayment.status === 'no_response');
                        setPayerPhone((current) => current || activePayment.payer_phone || activePayment.phone_number || data.order.phone || '');
                    } else if ((data.payments || []).some((payment) => payment.status === 'awaiting_manual_verification')) {
                        setStatus('awaiting_manual_verification');
                    } else if ((data.payments || []).some((payment) => payment.status === 'timeout')) {
                        setStatus('timeout');
                    } else if ((data.payments || []).some((payment) => payment.status === 'cancelled')) {
                        setStatus('cancelled');
                    } else if ((data.payments || []).some((payment) => payment.status === 'failed')) {
                        setStatus('failed');
                        const rejectedReference = (data.payments || []).find((payment) => payment.verificationOutcome === 'NOT_FOUND');
                        if (rejectedReference) setManualMessage(getManualVerificationMessage('NOT_FOUND'));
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
        if (!pollingEnabled) return undefined;

        let active = true;
        let timer;
        let attempts = 0;

        async function poll() {
            if (paymentCreatedAt && hasPaymentPollingExpired(paymentCreatedAt)) {
                setStatus('confirmation_pending');
                setManualReferenceAllowed(true);
                setIsChecking(false);
                setPollingEnabled(false);
                return;
            }
            setIsChecking(true);
            try {
                const query = new URLSearchParams({ orderId });
                const response = await fetch(`/api/mpesa/status?${query}`, { cache: 'no-store' });
                const data = await response.json();
                if (!active) return;
                setIsChecking(false);
                if (!response.ok) throw new Error('Payment status is temporarily unavailable.');
                if (data.status === 'unknown' && data.final) {
                    setStatus('failed');
                    setManualReferenceAllowed(false);
                    setError('No payment request was found. You can safely try again.');
                    setPollingEnabled(false);
                    return;
                }

                if (data.status === 'paid' || data.status === 'successful') {
                    setStatus('success');
                    setMpesaReceipt(data.mpesaReceiptNumber || '');
                    setOrder((current) => current ? { ...current, status: data.orderStatus || 'confirmed', payment_status: 'paid' } : current);
                    setPollingEnabled(false);
                    return;
                }
                if (data.status === 'awaiting_manual_verification') {
                    setStatus('awaiting_manual_verification');
                    setManualReferenceAllowed(true);
                    setOrder((current) => current ? { ...current, payment_status: 'awaiting_manual_verification' } : current);
                    setPollingEnabled(false);
                    return;
                }
                if (['failed', 'cancelled', 'timeout'].includes(data.status)) {
                    setStatus(data.status);
                    setPollingEnabled(false);
                    return;
                }
                setStatus(['initiating', 'no_response'].includes(data.status) ? data.status : 'pending');
                setPaymentCreatedAt((current) => current || data.createdAt || new Date().toISOString());
                setManualReferenceAllowed(data.manualReferenceAllowed === true);
                setError('');
                attempts += 1;
                const serverDelay = Math.max(0, Number(data.retryAfterSeconds) || 0) * 1000;
                timer = setTimeout(poll, Math.max(getPaymentPollDelay(attempts), serverDelay));
            } catch {
                if (active) {
                    setIsChecking(false);
                    attempts += 1;
                    timer = setTimeout(poll, getPaymentPollDelay(attempts));
                }
            }
        }

        poll();
        const expiryTimer = paymentCreatedAt ? setTimeout(() => {
            if (!active) return;
            setStatus('confirmation_pending');
            setManualReferenceAllowed(true);
            setIsChecking(false);
            setPollingEnabled(false);
        }, Math.max(0, new Date(paymentCreatedAt).getTime() + CUSTOMER_PAYMENT_POLL_LIMIT_MS - Date.now())) : null;
        return () => {
            active = false;
            if (timer) clearTimeout(timer);
            if (expiryTimer) clearTimeout(expiryTimer);
        };
    }, [pollingEnabled, orderId, paymentCreatedAt]);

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
                requestError.status = ['failed', 'cancelled', 'timeout'].includes(data.status) ? data.status : 'no_response';
                throw requestError;
            }
            setPaymentCreatedAt(new Date().toISOString());
            setStatus(data.status === 'initiating' || data.status === 'no_response' ? data.status : 'pending');
            setManualReferenceAllowed(data.manualReferenceAllowed === true);
            setPollingEnabled(true);
            trackEcommerceEvent('add_payment_info', { currency: 'KES', value: Number(order?.total || 0), payment_type: 'M-Pesa' });
            void fetch('/api/analytics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventName: 'payment_initiated', sessionId: window.sessionStorage.getItem('banjluxe_analytics_session'), pagePath: window.location.pathname, orderId, paymentMethod: 'mpesa', value: Number(order?.total || 0) }) }).catch(() => { });
            setError('');
        } catch (paymentError) {
            setError(paymentError.message);
            setStatus(paymentError.status || 'no_response');
            setManualReferenceAllowed(false);
            const unresolved = (paymentError.status || 'no_response') === 'no_response';
            if (unresolved) setPaymentCreatedAt((current) => current || new Date().toISOString());
            setPollingEnabled(unresolved);
        }
    };

    const maskedPayerPhone = payerPhone && payerPhone.length >= 6
        ? `${payerPhone.slice(0, 3)}****${payerPhone.slice(-3)}`
        : payerPhone;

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
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">{paymentWasManuallyVerified ? 'Payment Verified!' : getCustomerPaymentMessage('successful').title}</h1>
                    <p className="mt-3 text-stone-600">{paymentWasManuallyVerified && !['cancelled', 'refunded'].includes(order.status)
                        ? 'Payment Verified! Your order has been confirmed successfully.'
                        : ['cancelled', 'refunded'].includes(order.status)
                            ? 'Your payment has been received and verified. Our team will contact you about the next steps.'
                            : getCustomerPaymentMessage('successful').message}</p>
                    <div className="mt-6 grid gap-4 rounded-2xl bg-stone-50 p-5 text-sm text-stone-700 sm:grid-cols-2">
                        <p><span className="font-semibold text-stone-900">Order:</span> {order.order_reference}</p>
                        <p><span className="font-semibold text-stone-900">Amount:</span> KES {Number(order.total).toLocaleString('en-KE')}</p>
                        <p><span className="font-semibold text-stone-900">M-Pesa receipt:</span> {mpesaReceipt || 'Not available'}</p>
                        <p><span className="font-semibold text-stone-900">Payment status:</span> Paid</p>
                        <p><span className="font-semibold text-stone-900">Order status:</span> {order.status === 'confirmed' ? 'Confirmed' : order.status}</p>
                    </div>
                    <OrderProgress order={order} />
                    <Link href="/orders" className="mt-6 inline-flex rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">View My Order</Link>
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
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">M-Pesa Checkout</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">{paymentMessage.title}</h1>
                    <p className="mt-3 text-sm leading-7 text-stone-600">{paymentMessage.message}</p>

                    {status === 'initiating' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sm text-sky-800">
                            <div className="flex items-center gap-3"><span className="h-5 w-5 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700" aria-hidden="true" /><p className="font-semibold">{getCustomerPaymentMessage('initiating').title}</p></div>
                            <p className="mt-2">{getCustomerPaymentMessage('initiating').message}</p>
                        </div>
                    ) : null}

                    {status === 'pending' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
                            <div className="flex items-center gap-3"><span className="h-5 w-5 animate-spin rounded-full border-2 border-amber-300 border-t-amber-700" aria-hidden="true" /><p className="font-semibold">{isChecking ? getCustomerPaymentMessage('processing').title : getCustomerPaymentMessage('awaiting_pin').title}</p></div>
                            <p className="mt-2">{isChecking ? getCustomerPaymentMessage('processing').message : getCustomerPaymentMessage('awaiting_pin').message}</p>
                        </div>
                    ) : null}

                    {status === 'no_response' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-orange-200 bg-orange-50 p-5 text-sm text-orange-800">
                            <p className="font-semibold">{getCustomerPaymentMessage('no_response').title}</p>
                            <p className="mt-2">{getCustomerPaymentMessage('no_response').message}</p>
                        </div>
                    ) : null}

                    {status === 'awaiting_manual_verification' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-sm text-indigo-800">
                            <p className="font-semibold">{getCustomerPaymentMessage('pending').title}</p>
                            <p className="mt-2">{getCustomerPaymentMessage('pending').message}</p>
                            <p className="mt-2">{manualMessage || 'Your reference is in the administrator review queue. It is not marked paid until verified against merchant records.'}</p>
                        </div>
                    ) : null}

                    {status === 'confirmation_pending' ? (
                        <div role="status" className="mt-8 rounded-2xl border border-orange-200 bg-orange-50 p-5 text-sm text-orange-800">
                            <p className="font-semibold">{getCustomerPaymentMessage('confirmation_pending').title}</p>
                            <p className="mt-2">{getCustomerPaymentMessage('confirmation_pending').message}</p>
                        </div>
                    ) : null}

                    {['failed', 'cancelled', 'timeout'].includes(status) ? (
                        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                            <p className="font-semibold">{status === 'cancelled' ? getCustomerPaymentMessage('cancelled').title : getCustomerPaymentMessage(status).title}</p>
                            <p className="mt-2">{status === 'cancelled' ? getCustomerPaymentMessage('cancelled').message : getCustomerPaymentMessage(status).message}</p>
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

                    {order.payment_status !== 'paid' && (['idle', 'failed', 'cancelled', 'timeout', 'confirmation_pending'].includes(status) || (status === 'no_response' && manualReferenceAllowed)) ? (
                        <form onSubmit={async (event) => {
                            event.preventDefault();
                            setError('');
                            setManualMessage('');
                            try {
                                const response = await fetch(`/api/orders/${orderId}/manual-payment`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ reference: new FormData(event.currentTarget).get('reference'), phone: payerPhone }),
                                });
                                const result = await response.json();
                                if (!response.ok) {
                                    setManualMessage(getManualVerificationMessage(result.code));
                                    return;
                                }
                                setStatus('awaiting_manual_verification');
                                setManualReferenceAllowed(true);
                                setPollingEnabled(false);
                                setOrder((current) => current ? { ...current, payment_status: 'awaiting_manual_verification' } : current);
                                setManualMessage('Your reference has been submitted for administrator review. We will update your order after verification.');
                            } catch {
                                setManualMessage(getManualVerificationMessage('TEMPORARY_FAILURE'));
                            }
                        }} className="mt-6 space-y-3 rounded-2xl border border-stone-200 p-4">
                            <p className="font-semibold text-stone-800">Verify Your M-Pesa Payment</p>
                            <p className="text-sm text-stone-600">Enter the receipt from your Safaricom confirmation SMS. The reference will be checked against merchant records before the order is confirmed.</p>
                            <label className="block text-sm font-medium text-stone-700" htmlFor="manual-mpesa-reference">M-Pesa Transaction Reference</label>
                            <input id="manual-mpesa-reference" name="reference" required title="Enter the M-Pesa receipt number from your confirmation message." className="w-full rounded-xl border border-stone-300 px-4 py-3 uppercase" placeholder="Enter your M-Pesa receipt number." />
                            <button type="submit" className="w-full rounded-full border border-stone-400 px-5 py-3 text-sm font-semibold text-stone-800">Verify Payment</button>
                            {manualMessage ? <p role="status" className="text-sm text-stone-700">{manualMessage}</p> : null}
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
