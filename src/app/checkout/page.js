'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { formatCurrency } from '@/lib/store-data';
import { useToast } from '@/components/ui/ToastProvider';
import { trackEcommerceEvent } from '@/lib/analytics';

const normalizeWhatsAppNumber = (value) => value.replace(/[^0-9]/g, '').replace(/^0/, '254');

const absoluteImageUrl = (imageUrl) => {
    if (!imageUrl) return '';
    if (/^https?:\/\//i.test(imageUrl)) return imageUrl;

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    return new URL(imageUrl, siteUrl).toString();
};

export default function CheckoutPage() {
    const router = useRouter();
    const { items, subtotal, clearCart } = useCart();
    const { push } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [action, setAction] = useState('');
    const [error, setError] = useState('');
    const [formData, setFormData] = useState({ name: '', phone: '', address: '', notes: '' });
    const checkoutTracked = useRef(false);

    useEffect(() => {
        if (!items.length || checkoutTracked.current) return;
        checkoutTracked.current = true;
        trackEcommerceEvent('begin_checkout', {
            currency: 'KES',
            value: Number(subtotal || 0),
            items: items.map((item) => ({ item_id: item.id, item_name: item.name, price: Number(item.price || 0), quantity: Number(item.quantity || 1) })),
        });
    }, [items, subtotal]);

    const validateCustomerDetails = () => {
        if (!formData.name.trim() || !formData.phone.trim() || !formData.address.trim()) {
            setError('Please enter your name, phone number, and delivery address.');
            return false;
        }
        setError('');
        return true;
    };

    const handleWhatsApp = (event) => {
        event.preventDefault();
        if (!validateCustomerDetails()) return;

        setAction('whatsapp');
        try {
            const whatsappNumber = normalizeWhatsAppNumber(
                process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '254768130344'
            );

            const orderLines = items.map((item, index) => {
                const line = `${index + 1}. ${item.name} × ${item.quantity} — KES ${Number(item.price * item.quantity).toLocaleString('en-KE')}`;
                const imageUrl = absoluteImageUrl(item.image);
                return imageUrl ? `${line}\n   Image: ${imageUrl}` : line;
            });

            const message = [
                'Hello Step Into Style! 👋',
                'I would like to make an order inquiry.',
                '',
                'CUSTOMER DETAILS',
                `Name: ${formData.name}`,
                `Phone: ${formData.phone}`,
                `Delivery address: ${formData.address}`,
                formData.notes ? `Notes: ${formData.notes}` : null,
                '',
                'ORDER SUMMARY',
                ...orderLines,
                '',
                `TOTAL: KES ${Number(subtotal).toLocaleString('en-KE')}`,
                '',
                'Please confirm availability, delivery, and payment options. Thank you! 😊',
            ].filter((line) => line !== null).join('\n');

            window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
            push('Your order inquiry has been prepared on WhatsApp.', 'success');
        } catch (submitError) {
            setError('We could not open WhatsApp. Please try again or contact support.');
            push(submitError.message || 'Unable to open WhatsApp.', 'error');
        } finally {
            setAction('');
        }
    };

    const handleMpesaCheckout = async (event) => {
        event.preventDefault();
        if (!validateCustomerDetails()) return;

        setIsSubmitting(true);
        setAction('mpesa');
        setError('');

        try {
            const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

            const response = await fetch('/api/checkout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idempotencyKey,
                    name: formData.name,
                    phone: formData.phone,
                    address: formData.address,
                    notes: formData.notes,
                    items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
                }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to create your order.');

            clearCart();
            push('Order created. Continue to M-Pesa payment.', 'success');
            router.push(`/checkout/payment/${data.orderId}`);
        } catch (submitError) {
            setError(submitError.message || 'Unable to complete checkout.');
            push(submitError.message || 'Unable to complete checkout.', 'error');
            setIsSubmitting(false);
            setAction('');
        }
    };

    if (items.length === 0) {
        return (
            <div className="mx-auto max-w-5xl px-4 py-20 text-center">
                <h1 className="text-3xl font-semibold text-stone-900">Checkout is empty</h1>
                <p className="mt-3 text-stone-600">Add items to your bag before choosing a checkout option.</p>
                <Link href="/products" className="mt-6 inline-flex rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Continue shopping</Link>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
                <div className="rounded-[1.5rem] border border-stone-200 bg-white p-6 shadow-sm">
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Step 1 of 2</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">Checkout</h1>
                    <p className="mt-3 text-sm leading-7 text-stone-600">Choose to pay securely with M-Pesa or send an inquiry directly to our WhatsApp team.</p>

                    <form className="mt-8 space-y-4">
                        <div>
                            <label className="mb-2 block text-sm font-semibold text-stone-800">Full name</label>
                            <input required value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} className="w-full rounded-2xl border border-stone-300 px-4 py-3 outline-none focus:border-stone-900" />
                        </div>
                        <div>
                            <label className="mb-2 block text-sm font-semibold text-stone-800">Phone number</label>
                            <input required value={formData.phone} onChange={(event) => setFormData({ ...formData, phone: event.target.value })} className="w-full rounded-2xl border border-stone-300 px-4 py-3 outline-none focus:border-stone-900" placeholder="0712345678" />
                        </div>
                        <div>
                            <label className="mb-2 block text-sm font-semibold text-stone-800">Delivery address</label>
                            <textarea required value={formData.address} onChange={(event) => setFormData({ ...formData, address: event.target.value })} className="min-h-[120px] w-full rounded-2xl border border-stone-300 px-4 py-3 outline-none focus:border-stone-900" />
                        </div>
                        <div>
                            <label className="mb-2 block text-sm font-semibold text-stone-800">Additional notes</label>
                            <textarea value={formData.notes} onChange={(event) => setFormData({ ...formData, notes: event.target.value })} className="min-h-[100px] w-full rounded-2xl border border-stone-300 px-4 py-3 outline-none focus:border-stone-900" />
                        </div>
                        {error ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}

                        <button type="button" onClick={handleMpesaCheckout} disabled={isSubmitting} className="w-full rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition disabled:opacity-60">
                            {action === 'mpesa' ? 'Creating order…' : 'Checkout & Pay'}
                        </button>
                        <button type="button" onClick={handleWhatsApp} disabled={isSubmitting} className="w-full rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-900 transition hover:border-stone-900 disabled:opacity-60">
                            Send Inquiry via WhatsApp
                        </button>
                    </form>
                </div>

                <aside className="rounded-[1.5rem] border border-stone-200 bg-stone-900 p-6 text-white shadow-sm">
                    <h2 className="text-xl font-semibold">Order summary</h2>
                    <div className="mt-6 space-y-4">
                        {items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-4 text-sm text-stone-300">
                                <span>{item.name} × {item.quantity}</span>
                                <span className="shrink-0">{formatCurrency(item.price * item.quantity)}</span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-white/20 pt-4 text-base font-semibold">
                        <span>Total</span><span>{formatCurrency(subtotal)}</span>
                    </div>
                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl bg-emerald-600/20 p-4 text-sm leading-6 text-stone-200">
                            <p className="font-semibold text-white">M-Pesa payment</p>
                            <p className="mt-1">Create the order, then approve an STK Push on your phone.</p>
                        </div>
                        <div className="rounded-2xl bg-white/10 p-4 text-sm leading-6 text-stone-200">
                            <p className="font-semibold text-white">WhatsApp inquiry</p>
                            <p className="mt-1">Prepare a complete order message without creating or charging an order.</p>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}
