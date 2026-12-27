export const SUPPORT_CATEGORIES = Object.freeze({
    order: 'Order support',
    payment: 'Payments',
    delivery: 'Shipping & delivery',
    returns: 'Returns & refunds',
    product: 'Products',
    account: 'Account help',
    other: 'Other',
});

export function categoryLabel(category) {
    const key = String(category || '').trim().toLowerCase();
    return SUPPORT_CATEGORIES[key] || key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Other';
}