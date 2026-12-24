import { SUPPORT_CATEGORIES } from './constants.js';

export function cleanText(value, maxLength) {
    return String(value ?? '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/<[^>]*>/g, '')
        .trim()
        .slice(0, maxLength);
}

export function validateEnquiry(payload) {
    const categories = new Set(SUPPORT_CATEGORIES.map(({ value }) => value));
    const fullName = cleanText(payload?.fullName, 120);
    const email = cleanText(payload?.email, 254).toLowerCase();
    const phone = cleanText(payload?.phone, 40);
    const category = cleanText(payload?.category, 40);
    const orderNumber = cleanText(payload?.orderNumber, 80);
    const subject = cleanText(payload?.subject, 160).replace(/[\r\n]+/g, ' ');
    const message = cleanText(payload?.message, 5000);
    const idempotencyKey = cleanText(payload?.idempotencyKey, 64);

    const errors = {};
    if (fullName.length < 2) errors.fullName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
    if (phone && !/^[+()\d\s.-]{7,40}$/.test(phone)) errors.phone = 'Enter a valid phone number.';
    if (!categories.has(category)) errors.category = 'Choose an enquiry category.';
    if (category === 'order' && !orderNumber) errors.orderNumber = 'Add your order number for order enquiries.';
    if (subject.length < 3) errors.subject = 'Enter a subject of at least 3 characters.';
    if (message.length < 10) errors.message = 'Enter a message of at least 10 characters.';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) errors.idempotencyKey = 'Refresh the page and try again.';

    return {
        errors,
        enquiry: { full_name: fullName, email, phone: phone || null, category, order_number: orderNumber || null, subject, message, idempotency_key: idempotencyKey },
    };
}
