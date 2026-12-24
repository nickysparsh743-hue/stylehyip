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
