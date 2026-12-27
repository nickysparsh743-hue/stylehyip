import { test, expect } from '@playwright/test';

test('Contact support hub searches FAQs, filters categories, and fits mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const response = await page.goto('/contact', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Here for every step.' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Chat on WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\//);

    const search = page.getByRole('searchbox', { name: 'Search help articles' });
    await search.fill('M-Pesa');
    await expect(page.getByText('How do I pay using M-Pesa?', { exact: true })).toBeVisible();
    await expect(page.getByText('How do I place an order?', { exact: true })).toHaveCount(0);

    await search.fill('');
    await page.getByRole('button', { name: 'Shipping & delivery', exact: true }).click();
    await expect(page.getByText('How long does delivery take?', { exact: true })).toBeVisible();
    await expect(page.getByText('How do I pay using M-Pesa?', { exact: true })).toHaveCount(0);

    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(pageWidth).toBeLessThanOrEqual(390);
});

test('contact form enforces required fields before making a request', async ({ page }) => {
    let submissionRequests = 0;
    page.on('request', (request) => {
        if (request.url().includes('/api/support/enquiries') && request.method() === 'POST') submissionRequests += 1;
    });
    await page.goto('/contact', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    expect(submissionRequests).toBe(0);
    expect(await page.locator('input[name="fullName"]').evaluate((input) => input.validity.valid)).toBe(false);
});

test('support APIs validate public submissions and protect admin endpoints', async ({ request }) => {
    const invalidSubmission = await request.post('/api/support/enquiries', { data: {} });
    expect(invalidSubmission.status()).toBe(400);
    for (const route of ['/api/admin/support/enquiries', '/api/admin/support/faqs', '/api/admin/support/templates']) {
        expect((await request.get(route)).status(), route).toBe(401);
    }
});

test('mobile and tablet navigation keeps search, notifications, and bag accessible', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('button', { name: 'Search products' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Notifications/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Shopping bag/ })).toBeVisible();
    const bottomNav = page.getByRole('navigation', { name: 'Primary mobile navigation' });
    await expect(bottomNav).toBeVisible();
    for (const label of ['Home', 'Products', 'Categories', 'Bag']) await expect(bottomNav.getByRole('link', { name: label })).toBeVisible();
    expect(await bottomNav.evaluate((element) => getComputedStyle(element).position)).toBe('fixed');
    const whatsapp = page.getByRole('link', { name: 'Chat with us on WhatsApp' });
    if (await whatsapp.count()) {
        const whatsappBox = await whatsapp.boundingBox();
        const bottomNavBox = await bottomNav.boundingBox();
        expect(whatsappBox.y + whatsappBox.height).toBeLessThanOrEqual(bottomNavBox.y);
    }
    const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    const drawer = page.getByRole('dialog', { name: 'Mobile navigation' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'About Us' })).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'FAQs' })).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'Home', exact: true })).toHaveCount(0);
    const drawerBox = await drawer.boundingBox();
    const openBottomNavBox = await bottomNav.boundingBox();
    expect(drawerBox.y + drawerBox.height).toBeLessThanOrEqual(openBottomNavBox.y);
    await expect(bottomNav).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');

    await page.getByRole('button', { name: 'Search products' }).click();
    await expect(page.getByRole('searchbox', { name: 'Search products' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search products' }).fill('boots');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('searchbox', { name: 'Search products' })).toBeHidden();

    await menuButton.click();
    await bottomNav.getByRole('link', { name: 'Products' }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(drawer).toBeHidden();
    await expect(bottomNav.getByRole('link', { name: 'Products' })).toHaveAttribute('aria-current', 'page');

    for (const width of [320, 375, 390, 430, 768]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(menuButton).toBeVisible();
        await expect(bottomNav).toBeVisible();
        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(documentWidth, `Homepage overflows at ${width}px`).toBeLessThanOrEqual(width);
    }
});

test('desktop navigation is preserved and public content follows configured settings', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const settingsResponse = await request.get('/api/site-settings');
    expect(settingsResponse.status()).toBe(200);
    const { settings } = await settingsResponse.json();

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeHidden();
    const footer = page.locator('footer');
    for (const [key, slug, label] of [
        ['privacyPolicy', 'privacy', 'Privacy Policy'],
        ['termsAndConditions', 'terms', 'Terms and Conditions'],
        ['shippingPolicy', 'shipping', 'Shipping Policy'],
        ['returnPolicy', 'returns', 'Returns and Refund Policy'],
        ['cancellationPolicy', 'cancellation', 'Cancellation Policy'],
    ]) {
        if (String(settings.legal?.[key] || '').trim()) await expect(footer.getByRole('link', { name: label })).toHaveAttribute('href', `/legal/${slug}`);
    }
    for (const [key, label] of [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['twitter', 'X / Twitter'], ['youtube', 'YouTube'], ['linkedin', 'LinkedIn']]) {
        const value = String(settings.social?.[key] || '').trim();
        if (/^https?:\/\//i.test(value)) await expect(footer.getByRole('link', { name: label })).toHaveAttribute('href', new URL(value).toString());
    }
    const digits = String(settings.contact?.whatsappNumber || '').replace(/\D/g, '');
    const floatingWhatsApp = page.getByRole('link', { name: 'Chat with us on WhatsApp' });
    if (digits.length >= 8 && digits.length <= 15) await expect(floatingWhatsApp).toHaveAttribute('href', new RegExp(`^https://wa\.me/${digits}\\?text=`));
    else await expect(floatingWhatsApp).toHaveCount(0);

    await page.goto('/about', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (settings.about?.published && (settings.about.intro || settings.about.content)) {
        const aboutText = settings.about.title || settings.about.intro;
        if (aboutText) await expect(page.getByText(aboutText, { exact: false }).first()).toBeVisible();
    }

    await page.goto('/faqs', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeVisible();
    const firstQuestion = page.locator('button[aria-controls^="all-faq-"]').first();
    if (await firstQuestion.count()) {
        await firstQuestion.click();
        await expect(firstQuestion).toHaveAttribute('aria-expanded', 'true');
    }
});

test('storefront pages avoid horizontal overflow at required responsive widths', async ({ page }) => {
    test.setTimeout(120_000);
    for (const route of ['/', '/products', '/about', '/faqs', '/contact']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
            expect(documentWidth, `${route} overflows at ${width}px`).toBeLessThanOrEqual(width);
        }
    }
});
