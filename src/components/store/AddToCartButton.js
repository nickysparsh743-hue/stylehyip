'use client';

import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { trackEcommerceEvent } from '@/lib/analytics';
import { ShoppingBag } from 'lucide-react';

export default function AddToCartButton({ product, label = 'Add to cart' }) {
    const { addToCart } = useCart();
    const outOfStock = Number(product.stock || 0) <= 0;

    return (
        <div className="flex min-w-0 flex-wrap gap-1.5 sm:gap-3">
            <button
                type="button"
                onClick={() => {
                    addToCart(product);
                    trackEcommerceEvent('add_to_cart', {
                        currency: 'KES',
                        value: Number(product.price || 0),
                        items: [{ item_id: product.id, item_name: product.name, item_category: product.category_name || product.category, price: Number(product.price || 0), quantity: 1 }],
                    });
                }}
                className={`min-w-0 flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-2 py-2 text-[10px] font-semibold transition sm:flex-none sm:px-5 sm:py-3 sm:text-sm ${outOfStock
                    ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                    : 'bg-stone-900 text-white hover:bg-stone-700'
                    }`}
                disabled={outOfStock}
            >
                {outOfStock ? 'Out of stock' : <><ShoppingBag size={16} strokeWidth={1.75} aria-hidden="true" />{label}</>}
            </button>
            <Link
                href="/cart"
                className="hidden rounded-full border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-900 hover:text-stone-900 sm:inline-flex"
            >
                View cart
            </Link>
        </div>
    );
}
