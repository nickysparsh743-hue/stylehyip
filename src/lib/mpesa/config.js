import 'server-only';

function normalizeCallbackUrl(callbackUrl, siteUrl) {
    const candidate = String(callbackUrl || `${String(siteUrl).replace(/\/$/, '')}/api/payments/mpesa/callback`).trim();
    let url;
    try {
        url = new URL(candidate);
    } catch {
        throw new Error('MPESA_CALLBACK_URL must be a valid absolute URL.');
    }

    if (url.hostname === 'bandjluxe.com') url.hostname = 'www.bandjluxe.com';
    if (url.pathname === '/api/mpesa/callback') url.pathname = '/api/payments/mpesa/callback';

    const localhostHosts = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localhostHosts.has(url.hostname))) {
        throw new Error('MPESA_CALLBACK_URL must use HTTPS unless it is a localhost development callback.');
    }
    if (!localhostHosts.has(url.hostname) && url.protocol !== 'https:') {
        throw new Error('Public M-Pesa callbacks must use HTTPS.');
    }

    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/$/, '');
}

export function getMpesaConfig() {
    const envName = (process.env.MPESA_ENV || 'sandbox').trim().toLowerCase();
    const consumerKey = process.env.MPESA_CONSUMER_KEY;
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
    const businessShortCode = process.env.MPESA_SHORTCODE;
    const passkey = process.env.MPESA_PASSKEY;
    const callbackUrl = process.env.MPESA_CALLBACK_URL || process.env.NEXT_PUBLIC_MPESA_CALLBACK_URL;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

    if (!consumerKey) {
        throw new Error('MPESA_CONSUMER_KEY is missing.');
    }

    if (!consumerSecret) {
        throw new Error('MPESA_CONSUMER_SECRET is missing.');
    }

    if (!businessShortCode) {
        throw new Error('MPESA_SHORTCODE is missing.');
    }

    if (!passkey) {
        throw new Error('MPESA_PASSKEY is missing.');
    }

    const baseUrl = envName === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';

    const resolvedCallbackUrl = normalizeCallbackUrl(callbackUrl, siteUrl);
    return {
        env: envName,
        baseUrl,
        callbackUrl: resolvedCallbackUrl,
        consumerKey,
        consumerSecret,
        businessShortCode,
        passkey,
    };
}
