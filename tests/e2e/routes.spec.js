import { test, expect } from '@playwright/test';

const publicRoutes = [
    '/', '/products', '/shop', '/categories', '/about', '/contact', '/cart', '/checkout',
    '/auth', '/auth/login', '/auth/signup', '/auth/reset', '/auth/confirm', '/forgot-password', '/update-password',
    '/notifications',
    '/search', '/legal/privacy', '/legal/terms', '/legal/returns', '/legal/shipping', '/legal/cancellation', '/legal/cookies',
];

const adminRoutes = [
    '/admin', '/admin/products', '/admin/products/new', '/admin/categories', '/admin/customers',
    '/admin/users', '/admin/orders', '/admin/inventory',
    '/admin/activity', '/admin/administrators', '/admin/invitations', '/admin/customer-requests',
    '/admin/settings', '/admin/seo', '/admin/manual-payments', '/admin/analytics',
];

for (const route of publicRoutes) {
    test(`public route ${route} renders`, async ({ page }) => {
        const pageErrors = [];
        const consoleErrors = [];
        const serverErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') consoleErrors.push(message.text());
        });
        page.on('response', (response) => {
            if (response.status() >= 500 && new URL(response.url()).origin === 'http://localhost:3000') {
                serverErrors.push(`${response.status()} ${response.url()}`);
            }
        });
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect(response, `No response for ${route}`).toBeTruthy();
        expect(response.status(), `${route} returned HTTP ${response.status()}`).toBe(200);
        await expect(page.locator('body')).toBeVisible();
        expect(pageErrors, `Uncaught browser errors on ${route}`).toEqual([]);
        expect(consoleErrors, `Browser console errors on ${route}`).toEqual([]);
        expect(serverErrors, `Server errors on ${route}`).toEqual([]);
        const brokenLocalImages = await page.locator('img').evaluateAll((images) => images.filter((image) => image.src.startsWith(window.location.origin) && image.complete && image.naturalWidth === 0).map((image) => image.src));
        expect(brokenLocalImages, `Broken local images on ${route}`).toEqual([]);
    });
}

for (const route of adminRoutes) {
    test(`unauthenticated admin route ${route} is protected`, async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect(response, `No response for ${route}`).toBeTruthy();
        expect(response.status(), `${route} returned HTTP ${response.status()}`).toBeLessThan(500);
        await expect(page).toHaveURL(/\/auth\/login/);
        expect(pageErrors, `Uncaught browser errors on ${route}`).toEqual([]);
    });
}

test('private customer pages redirect to login when unauthenticated', async ({ page }) => {
    for (const route of ['/profile', '/orders']) {
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect(response?.status() || 0, `${route} did not return a response`).toBeLessThan(500);
        await expect(page).toHaveURL(/\/auth\/login/);
    }
});

test('unknown product and category slugs return 404', async ({ request }) => {
    for (const route of ['/products/seo-test-missing-product', '/product/seo-test-missing-product', '/categories/seo-test-missing-category']) {
        const response = await request.get(route);
        expect(response.status(), `${route} should not return a soft 404`).toBe(404);
    }
});

test('catalog items can be added to cart and checkout validates before submission', async ({ page, request }) => {
    const response = await request.get('/api/products');
    expect(response.status()).toBe(200);
    const products = await response.json();
    const product = products.find((item) => Number(item.stock) > 0);
    test.skip(!product, 'No in-stock catalog items are available in the connected Supabase project.');
    await page.goto('/products', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Loading products…')).toBeHidden({ timeout: 15_000 });
    const productCard = page.getByRole('article').filter({ has: page.getByRole('link', { name: product.name, exact: true }) });
    const addButton = productCard.getByRole('button', { name: 'Add', exact: true });
    await expect(addButton).toBeVisible({ timeout: 15_000 });
    await expect(addButton).toBeEnabled();
    await addButton.click();
    await page.goto('/cart', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(product.name, { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await expect(page.getByRole('button', { name: 'Checkout & Pay' })).toBeVisible();
    await page.getByRole('button', { name: 'Checkout & Pay' }).click();
    await expect(page.getByText('Please enter your name, phone number, and delivery address.')).toBeVisible();
    await expect(page).toHaveURL(/\/checkout$/);
});

test('API permits public reads and rejects unauthenticated mutations', async ({ request }) => {
    test.setTimeout(120_000);
    for (const route of ['/api/categories', '/api/site-settings']) {
        const response = await request.get(route);
        expect(response.status(), `${route} returned ${response.status()}`).toBe(200);
    }
    expect((await request.get('/api/products')).status()).toBe(200);
    expect((await request.get('/api/orders')).status()).toBe(401);
    expect((await request.get('/api/profile')).status()).toBe(405);
    expect((await request.get('/api/notifications')).status()).toBe(401);
    expect((await request.get('/api/admin/dashboard')).status()).toBe(401);
    const adminApiPaths = [
        '/api/admin/activity', '/api/admin/customer-requests', '/api/admin/manual-payments', '/api/admin/customers/00000000-0000-0000-0000-000000000000',
        '/api/admin/invitations', '/api/admin/inventory', '/api/admin/orders', '/api/admin/users', '/api/admin/analytics',
    ];
    for (const route of adminApiPaths) expect((await request.get(route)).status(), route).toBe(401);
    for (const route of ['/api/mpesa/status', '/api/auth/password', '/api/auth/change-password', '/api/mpesa/callback', '/api/payments/mpesa/callback']) {
        const response = await request.get(route);
        expect(response.status(), `${route} returned ${response.status()}`).toBeLessThan(500);
    }
    expect((await request.get('/api/products?search=white%20bag')).status()).toBe(200);
    const injectionSearch = await request.get('/api/products?search=%22%2Cis_active.eq.false%29%2Cname.ilike.%25x');
    expect(injectionSearch.status()).toBe(200);
    for (const [route, method, data] of [
        ['/api/products', 'post', { name: 'QA test product' }],
        ['/api/categories', 'post', { name: 'QA test category' }],
        ['/api/site-settings', 'put', { section: 'seo', values: {} }],
    ]) {
        const response = await request[method](route, { data });
        expect([401, 403]).toContain(response.status());
    }
    expect((await request.post('/api/checkout', { data: {} })).status()).toBe(400);
    expect((await request.post('/api/customer-requests', { data: {} })).status()).toBe(400);
    expect((await request.post('/api/payments/mpesa/stkpush', { data: {} })).status()).toBe(400);
});

test('SEO endpoints publish a sitemap and safe robots policy', async ({ request }) => {
    const robotsResponse = await request.get('/robots.txt');
    expect(robotsResponse.status()).toBe(200);
    const robotsText = await robotsResponse.text();
    expect(robotsText).toContain('Sitemap:');
    expect(robotsText).toContain('Allow: /');
    expect(robotsText).toContain('Disallow: /admin/');

    const sitemapResponse = await request.get('/sitemap.xml');
    expect(sitemapResponse.status()).toBe(200);
    const xml = await sitemapResponse.text();
    expect(xml).toContain('<urlset');
    const settingsResponse = await request.get('/api/site-settings');
    expect(settingsResponse.status()).toBe(200);
    const { settings } = await settingsResponse.json();
    const origin = new URL(settings.seo.canonicalUrl || settings.general.websiteUrl || 'https://banjluxe.com');
    expect(xml).toContain(origin.hostname);
    expect(xml).not.toContain('/admin/');
    expect(xml).not.toContain('/api/');
});

test('primary public pages contain a unique title and canonical link', async ({ page }) => {
    test.setTimeout(90_000);
    page.setDefaultNavigationTimeout(30_000);
    for (const route of ['/', '/products', '/categories', '/about', '/contact']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect((await page.title()).trim()).not.toBe('');
        await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    }
});

test('login form validates credentials locally without attempting authentication', async ({ page }) => {
    let authRequestCount = 0;
    page.on('request', (request) => {
        if (/\/auth\/v1\/token\?.*grant_type=password/i.test(request.url()) && request.method() === 'POST') authRequestCount += 1;
    });
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill('qa@example.com');
    await page.locator('input[type="password"]').fill('x');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Password must be at least 6 characters')).toBeVisible();
    expect(authRequestCount).toBe(0);
});

test('homepage JSON-LD contains Organization and WebSite records', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(scripts.length).toBeGreaterThan(0);
    const records = scripts.flatMap((script) => {
        const parsed = JSON.parse(script);
        return Array.isArray(parsed) ? parsed : [parsed];
    });
    expect(records.some((record) => record['@type'] === 'Organization')).toBeTruthy();
    expect(records.some((record) => record['@type'] === 'WebSite')).toBeTruthy();
});

test('live product and category pages expose unique metadata and structured data', async ({ page, request }) => {
    const settingsResponse = await request.get('/api/site-settings');
    expect(settingsResponse.status()).toBe(200);
    const { settings } = await settingsResponse.json();
    const configuredHostname = new URL(settings.seo.canonicalUrl || settings.general.websiteUrl || 'https://banjluxe.com').hostname;
    const productResponse = await request.get('/api/products');
    expect(productResponse.status()).toBe(200);
    const products = await productResponse.json();
    if (products.length) {
        const product = products[0];
        await page.goto(`/products/${product.slug}`, { waitUntil: 'domcontentloaded' });
        const pageTitle = await page.title();
        expect(pageTitle.includes(product.name) || pageTitle.includes(product.seo_title || '')).toBeTruthy();
        const productCanonical = new URL(await page.locator('link[rel="canonical"]').getAttribute('href'));
        expect(productCanonical.hostname).toBe(configuredHostname);
        const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
        const records = scripts.flatMap((script) => {
            const parsed = JSON.parse(script);
            return Array.isArray(parsed) ? parsed : [parsed];
        });
        const productRecord = records.find((record) => record['@type'] === 'Product');
        expect(productRecord?.name).toBe(product.name);
        expect(productRecord?.offers?.priceCurrency).toBe('KES');
        if (productRecord?.aggregateRating) {
            expect(Number(productRecord.aggregateRating.ratingValue)).toBeGreaterThanOrEqual(1);
            expect(Number(productRecord.aggregateRating.ratingValue)).toBeLessThanOrEqual(5);
            expect(Number(productRecord.aggregateRating.reviewCount)).toBeGreaterThan(0);
        }
    }

    const categoryResponse = await request.get('/api/categories');
    expect(categoryResponse.status()).toBe(200);
    const categories = await categoryResponse.json();
    if (categories.length) {
        const category = categories[0];
        await page.goto(`/categories/${category.slug}`, { waitUntil: 'domcontentloaded' });
        expect(await page.title()).toContain(category.name);
        const categoryCanonical = new URL(await page.locator('link[rel="canonical"]').getAttribute('href'));
        expect(categoryCanonical.hostname).toBe(configuredHostname);
        const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
        expect(scripts.some((script) => JSON.parse(script)['@type'] === 'BreadcrumbList')).toBeTruthy();
    }
});

test('private routes publish noindex metadata', async ({ page }) => {
    for (const route of ['/cart', '/checkout', '/search', '/auth/login']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    }
});

test('checkout resumes a pending payment after refresh and stops when the payment is confirmed', async ({ page }) => {
    const orderId = 'c0a80123-4567-489a-8abc-123456789abc';
    let statusRequests = 0;
    let confirmed = false;
    await page.route(`**/api/orders/${orderId}`, (route) => {
        const paidAfterRefresh = confirmed;
        return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                order: paidAfterRefresh
                    ? { id: orderId, order_reference: 'SIS-12345678-TEST', status: 'confirmed', payment_status: 'paid', total: 1200, customer_name: 'Test Customer', phone: '254712345678', delivery_address: 'Test address', paid_at: new Date().toISOString() }
                    : { id: orderId, order_reference: 'SIS-12345678-TEST', status: 'pending_payment', payment_status: 'pending', total: 1200, customer_name: 'Test Customer', phone: '254712345678', delivery_address: 'Test address' },
                items: [],
                payments: paidAfterRefresh
                    ? [{ status: 'successful', amount: 1200, payer_phone: '254712345678', mpesa_receipt_number: 'QK12AB34CD', created_at: new Date().toISOString() }]
                    : [{ status: 'pending', amount: 1200, payer_phone: '254712345678', created_at: new Date().toISOString() }],
            }),
        });
    });
    await page.route('**/api/mpesa/status?*', (route) => {
        statusRequests += 1;
        confirmed = true;
        return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, status: 'successful', amount: 1200, mpesaReceiptNumber: 'QK12AB34CD', orderStatus: 'confirmed', orderPaymentStatus: 'paid', final: true }),
        });
    });

    await page.goto(`/checkout/payment/${orderId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Payment Successful!' })).toBeVisible();
    await expect(page.getByText('SIS-12345678-TEST')).toBeVisible();
    await expect(page.getByText('QK12AB34CD')).toBeVisible();
    await expect(page.getByRole('link', { name: 'View My Order' })).toHaveAttribute('href', '/orders');
    await expect.poll(() => statusRequests, { timeout: 8_000 }).toBe(1);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Payment Successful!' })).toBeVisible();
    await expect(page.getByText('QK12AB34CD')).toBeVisible();
    expect(statusRequests).toBe(1);
});

test('expired frontend polling exposes safe receipt review instead of retrying an unresolved STK attempt', async ({ page }) => {
    const orderId = 'c0a80123-4567-489a-8abc-123456789abd';
    let statusRequests = 0;
    let submittedBody;
    await page.route(`**/api/orders/${orderId}`, (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
            order: { id: orderId, order_reference: 'SIS-87654321-TEST', status: 'pending_payment', payment_status: 'pending', total: 1200, customer_name: 'Test Customer', phone: '254712345678', delivery_address: 'Test address' },
            items: [],
            payments: [{ status: 'no_response', amount: 1200, payer_phone: '254712345678', created_at: new Date(Date.now() - 3 * 60 * 1000).toISOString() }],
        }),
    }));
    await page.route('**/api/mpesa/status?*', (route) => {
        statusRequests += 1;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, status: 'no_response', final: false }) });
    });
    await page.route(`**/api/orders/${orderId}/manual-payment`, async (route) => {
        submittedBody = route.request().postDataJSON();
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, status: 'awaiting_manual_verification', duplicate: false, manualReview: true }) });
    });

    await page.goto(`/checkout/payment/${orderId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Payment Confirmation Pending' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry with STK Push' })).toHaveCount(0);
    await page.locator('#manual-mpesa-reference').fill('QK12AB34CD');
    await page.getByRole('button', { name: 'Verify Payment' }).click();
    await expect(page.getByText(/submitted for administrator review/)).toBeVisible();
    expect(submittedBody.reference).toBe('QK12AB34CD');
    expect(submittedBody).not.toHaveProperty('amount');
    expect(statusRequests).toBe(0);
});

test('invalid M-Pesa reference displays customer guidance', async ({ page }) => {
    const orderId = 'c0a80123-4567-489a-8abc-123456789abe';
    await page.route(`**/api/orders/${orderId}`, (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
            order: { id: orderId, order_reference: 'SIS-11111111-TEST', status: 'pending_payment', payment_status: 'unpaid', total: 1200, customer_name: 'Test Customer', phone: '254712345678', delivery_address: 'Test address' },
            items: [],
            payments: [],
        }),
    }));
    await page.route(`**/api/orders/${orderId}/manual-payment`, (route) => route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INVALID_REFERENCE', error: 'The reference number entered appears invalid. Please check your M-Pesa confirmation message.' }),
    }));

    await page.goto(`/checkout/payment/${orderId}`, { waitUntil: 'domcontentloaded' });
    await page.locator('#manual-mpesa-reference').fill('bad');
    await page.getByRole('button', { name: 'Verify Payment' }).click();
    await expect(page.getByText('The reference number entered appears invalid. Please check your M-Pesa confirmation message.')).toBeVisible();
});
