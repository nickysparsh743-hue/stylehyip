import { getCategories } from '@/lib/services/category.service';
import { getProducts } from '@/lib/services/product.service';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { getPublicSupportFaqs } from '@/lib/services/support.service';
import { absoluteUrl, getSiteOrigin, productSeo, plainText } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
    const [settings, products, categories, faqs] = await Promise.all([
        getPublicSiteSettings(),
        getProducts(),
        getCategories(),
        getPublicSupportFaqs().catch(() => []),
    ]);
    const origin = getSiteOrigin(settings);
    const now = new Date();
    const staticRoutes = [
        ['/', 1, 'weekly'], ['/products', 0.9, 'weekly'], ['/categories', 0.8, 'weekly'],
        ['/contact', 0.6, 'monthly'],
    ].map(([path, priority, changeFrequency]) => ({ url: absoluteUrl(path, origin), lastModified: now, changeFrequency, priority }));
    if (settings.about?.published === true && (String(settings.about.intro || '').trim() || plainText(settings.about.content).trim())) {
        staticRoutes.push({ url: absoluteUrl('/about', origin), lastModified: now, changeFrequency: 'monthly', priority: 0.6 });
    }
    if (faqs.length) staticRoutes.push({ url: absoluteUrl('/faqs', origin), lastModified: now, changeFrequency: 'monthly', priority: 0.6 });
    const legalSlugs = { privacyPolicy: 'privacy', termsAndConditions: 'terms', returnPolicy: 'returns', shippingPolicy: 'shipping', cancellationPolicy: 'cancellation' };
    const legalRoutes = Object.entries(legalSlugs)
        .filter(([key]) => typeof settings.legal[key] === 'string' && settings.legal[key].trim())
        .map(([, slug]) => ({
            url: absoluteUrl(`/legal/${slug}`, origin),
            lastModified: now,
            changeFrequency: 'yearly',
            priority: 0.3,
        }));
    const productRoutes = products.filter((product) => product.is_active !== false).map((product) => ({
        url: productSeo(product, settings, origin).url,
        lastModified: product.created_at ? new Date(product.created_at) : now,
        changeFrequency: 'weekly',
        priority: 0.8,
        images: product.image_url ? [product.image_url] : undefined,
    }));
    const categoryRoutes = categories.filter((category) => category.is_active !== false).map((category) => ({
        url: absoluteUrl(`/categories/${category.slug}`, origin),
        lastModified: category.created_at ? new Date(category.created_at) : now,
        changeFrequency: 'weekly',
        priority: 0.7,
        images: category.background_image_url ? [category.background_image_url] : undefined,
    }));
    return [...staticRoutes, ...legalRoutes, ...categoryRoutes, ...productRoutes];
}
