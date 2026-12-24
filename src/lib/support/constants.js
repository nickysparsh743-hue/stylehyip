export const SUPPORT_CATEGORIES = [
    { value: 'general', label: 'General enquiry' },
    { value: 'order', label: 'Order enquiries' },
    { value: 'payment_mpesa', label: 'Payment and M-Pesa issues' },
    { value: 'shipping', label: 'Shipping and delivery' },
    { value: 'returns_refunds', label: 'Returns and refunds' },
    { value: 'product', label: 'Product enquiries' },
    { value: 'account', label: 'Account issues' },
    { value: 'complaint', label: 'Complaints' },
    { value: 'technical', label: 'Technical support' },
    { value: 'other', label: 'Other' },
];

export const FAQ_CATEGORIES = [
    { value: 'orders', label: 'Orders' },
    { value: 'payments', label: 'Payments & M-Pesa' },
    { value: 'shipping', label: 'Shipping & delivery' },
    { value: 'returns', label: 'Returns & refunds' },
    { value: 'products', label: 'Products' },
    { value: 'accounts', label: 'Customer accounts' },
    { value: 'general', label: 'General support' },
];

export const ENQUIRY_STATUSES = [
    { value: 'new', label: 'New' },
    { value: 'open', label: 'Open' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'awaiting_customer_response', label: 'Awaiting Customer Response' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'closed', label: 'Closed' },
];

export function categoryLabel(category) {
    return SUPPORT_CATEGORIES.find((item) => item.value === category)?.label || 'Other';
}
