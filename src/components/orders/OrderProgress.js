'use client';

const steps = [
    'Order Placed',
    'Payment Confirmed',
    'Order Confirmed',
    'Processing',
    'Shipped / Out for Delivery',
    'Delivered',
];

const orderStage = {
    pending_payment: 0,
    pending: 0,
    confirmed: 2,
    processing: 3,
    paid: 3,
    shipped: 4,
    delivered: 5,
};

export default function OrderProgress({ order }) {
    const paid = order?.payment_status === 'paid';
    const cancelled = ['cancelled', 'refunded'].includes(order?.status);
    const stage = cancelled ? 1 : paid ? (orderStage[order?.status] ?? 2) : 0;

    return (
        <section aria-label="Order progress" className="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-5">
            <h2 className="font-semibold text-stone-900">Order progress</h2>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {steps.map((label, index) => {
                    const stepPaid = index >= 1;
                    const complete = index === 0 || (stepPaid && paid && index <= stage && (index <= 1 || !cancelled));
                    return (
                        <li key={label} aria-current={complete && index === stage ? 'step' : undefined} className={`rounded-xl border p-3 text-sm ${complete ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-stone-200 bg-white text-stone-500'}`}>
                            <span className="mr-2 font-semibold">{complete ? '✓' : `${index + 1}.`}</span>{label}
                        </li>
                    );
                })}
            </ol>
            {!paid ? <p className="mt-4 text-sm text-stone-600">{order?.payment_status === 'awaiting_manual_verification' ? 'Payment reference is awaiting administrator verification; the order is not yet confirmed.' : 'The order is not confirmed until Safaricom or an administrator verifies payment.'}</p> : null}
            {cancelled ? <p className="mt-3 text-sm text-rose-700">This order is {order.status}. {paid ? 'A verified payment arrived after cancellation; our team must resolve or refund it.' : 'It will not progress further.'}</p> : null}
        </section>
    );
}
