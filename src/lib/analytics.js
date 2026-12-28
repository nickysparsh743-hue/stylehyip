'use client';

export function trackEcommerceEvent(eventName, parameters = {}) {
    if (typeof window === 'undefined') return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(['event', eventName, parameters]);
}
