import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

export const PASSWORD_FLOW_COOKIE = 'stylehyip_password_flow';
const FLOW_TTL_SECONDS = 15 * 60;

function getSigningKey() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error('Password flow signing key is not configured.');
    return key;
}

function sign(value) {
    return createHmac('sha256', getSigningKey()).update(value).digest('base64url');
}

export function createPasswordFlowToken({ type, userId, invitationId = null }) {
    const payload = Buffer.from(JSON.stringify({
        type,
        userId,
        invitationId,
        expiresAt: Math.floor(Date.now() / 1000) + FLOW_TTL_SECONDS,
    })).toString('base64url');
    return `${payload}.${sign(payload)}`;
}

export function verifyPasswordFlowToken(token, userId) {
    if (typeof token !== 'string') return null;
    const [payload, signature, extra] = token.split('.');
    if (!payload || !signature || extra) return null;

    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

    try {
        const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (value.userId !== userId || !['activation', 'recovery'].includes(value.type)) return null;
        if (!Number.isInteger(value.expiresAt) || value.expiresAt < Math.floor(Date.now() / 1000)) return null;
        if (value.type === 'activation' && !value.invitationId) return null;
        return value;
    } catch {
        return null;
    }
}

export function getSiteUrl(request) {
    const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (!configuredUrl && process.env.NODE_ENV === 'production') {
        throw new Error('NEXT_PUBLIC_SITE_URL must be configured for password emails.');
    }

    let url;
    try {
        // Accept the common typo https//:domain and normalize it to https://domain.
        const normalizedConfiguredUrl = configuredUrl
            ?.replace(/^https\/\/:/i, 'https://')
            ?.replace(/^http\/\/:/i, 'http://');
        url = new URL(normalizedConfiguredUrl || new URL(request.url).origin);
    } catch {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('NEXT_PUBLIC_SITE_URL must be a valid absolute URL.');
        }
        url = new URL(new URL(request.url).origin);
    }

    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Password email redirects must use HTTP or HTTPS.');
    }
    if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
        throw new Error('Password email redirects must use HTTPS in production.');
    }
    return url.origin;
}

export function getAuthCallbackUrl(request, flow, invitationId = null) {
    const url = new URL('/auth/confirm', `${getSiteUrl(request)}/`);
    url.searchParams.set('flow', flow);
    url.searchParams.set('next', '/update-password');
    if (invitationId) url.searchParams.set('invitationId', invitationId);
    return url.toString();
}
