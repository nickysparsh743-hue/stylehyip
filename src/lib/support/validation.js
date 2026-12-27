import { SUPPORT_CATEGORIES } from './constants.js';

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanText(value, maxLength = 2000) {
    if (typeof value !== 'string') return '';
    return value.replace(CONTROL_CHARACTERS, '').trim().slice(0, maxLength);
}

export function validateEnquiry(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const enquiry = {
        fullName: cleanText(input.fullName, 120),
        email: cleanText(input.email, 254).toLowerCase(),
        phone: cleanText(input.phone, 40),
        category: cleanText(input.category, 40).toLowerCase(),
        orderNumber: cleanText(input.orderNumber, 80),
        subject: cleanText(input.subject, 180),
        message: cleanText(input.message, 5000),
    };
    const errors = {};

    if (enquiry.fullName.length < 2) errors.fullName = 'Enter your name.';
    if (!EMAIL_PATTERN.test(enquiry.email)) errors.email = 'Enter a valid email address.';
    if (enquiry.phone.length > 40) errors.phone = 'Phone number is too long.';
    if (!Object.hasOwn(SUPPORT_CATEGORIES, enquiry.category)) errors.category = 'Choose a valid enquiry category.';
    if (!enquiry.subject) errors.subject = 'Enter a subject.';
    if (enquiry.message.length < 10) errors.message = 'Message must be at least 10 characters.';

    return { valid: Object.keys(errors).length === 0, errors, enquiry };
}