'use client';

let sessionId;

function getSessionId() {
    if (typeof window === 'undefined') return null;
    if (sessionId) return sessionId;
    sessionId = window.sessionStorage.getItem('banjluxe_analytics_session');
    if (!sessionId) {
        sessionId = (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
        window.sessionStorage.setItem('banjluxe_analytics_session', sessionId);
    }
    return sessionId;
}

export function trackEcommerceEvent(eventName, parameters = {}) {
    if (typeof window === 'undefined') return;
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag === 'function') window.gtag('event', eventName, parameters);

    const mappedEvents = new Map([
        ['add_to_cart', 'add_to_cart'],
        ['remove_from_cart', 'remove_from_cart'],
        ['begin_checkout', 'checkout_initiated'],
        ['purchase', 'purchase'],
        ['view_item', 'product_view'],
    ]);
    if (!mappedEvents.has(eventName)) return;
    const serverEventName = mappedEvents.get(eventName);
    void fetch('/api/analytics', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
            eventName: serverEventName,
            sessionId: getSessionId(),
            pagePath: window.location.pathname,
            productId: parameters.items?.[0]?.item_id || null,
            value: parameters.value || null,
            quantity: parameters.items?.[0]?.quantity || null,
        })
    }).catch(() => { });
}

export function trackAnalyticsEvent(eventName, parameters = {}) {
    if (typeof window === 'undefined') return;
    void fetch('/api/analytics', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
            eventName,
            sessionId: getSessionId(),
            pagePath: window.location.pathname,
            productId: parameters.productId || null,
            orderId: parameters.orderId || null,
            categoryId: parameters.categoryId || null,
            paymentMethod: parameters.paymentMethod || null,
            value: parameters.value || null,
            quantity: parameters.quantity || null,
        })
    }).catch(() => { });
}
