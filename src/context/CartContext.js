'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { trackEcommerceEvent } from '@/lib/analytics';

const CartContext = createContext(null);

export function CartProvider({ children }) {
    const [items, setItems] = useState([]);
    const [isHydrated, setIsHydrated] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }

        const hydrateCart = () => {
            try {
                const saved = window.localStorage.getItem('stylehyip-cart');
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (Array.isArray(parsed)) {
                        setItems(parsed);
                    }
                }
            } catch (error) {
                console.error('Failed to parse cart data', error);
            } finally {
                setIsHydrated(true);
            }
        };

        queueMicrotask(hydrateCart);
    }, []);

    useEffect(() => {
        if (!isHydrated || typeof window === 'undefined') {
            return;
        }

        window.localStorage.setItem('stylehyip-cart', JSON.stringify(items));
    }, [items, isHydrated]);

    const addToCart = (product, quantity = 1) => {
        setItems((currentItems) => {
            const existingItem = currentItems.find((item) => item.id === product.id);
            if (existingItem) {
                const nextQuantity = Math.min(existingItem.quantity + quantity, Number(product.stock || 0));
                return currentItems.map((item) =>
                    item.id === product.id ? { ...item, quantity: Math.max(0, nextQuantity) } : item
                );
            }
            const initialQuantity = Math.min(quantity, Number(product.stock || 0));
            if (initialQuantity <= 0) return currentItems;
            return [...currentItems, { ...product, quantity: initialQuantity }];
        });
    };

    const updateQuantity = (productId, quantity) => {
        setItems((currentItems) => {
            if (quantity <= 0) {
                return currentItems.filter((item) => item.id !== productId);
            }
            return currentItems.map((item) =>
                item.id === productId ? { ...item, quantity: Math.min(quantity, Number(item.stock || 0)) } : item
            );
        });
    };

    const removeFromCart = (productId) => {
        setItems((currentItems) => {
            const removed = currentItems.find((item) => item.id === productId);
            if (removed) trackEcommerceEvent('remove_from_cart', { currency: 'KES', value: Number(removed.price || 0) * Number(removed.quantity || 1), items: [{ item_id: removed.id, item_name: removed.name, quantity: Number(removed.quantity || 1), price: Number(removed.price || 0) }] });
            return currentItems.filter((item) => item.id !== productId);
        });
    };

    const clearCart = () => setItems([]);

    const subtotal = useMemo(
        () => items.reduce((total, item) => total + item.price * item.quantity, 0),
        [items]
    );

    const itemCount = useMemo(() => items.reduce((count, item) => count + item.quantity, 0), [items]);

    return (
        <CartContext.Provider
            value={{
                items,
                addToCart,
                updateQuantity,
                removeFromCart,
                clearCart,
                subtotal,
                itemCount,
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    const context = useContext(CartContext);
    if (!context) {
        throw new Error('useCart must be used within a CartProvider');
    }
    return context;
}
