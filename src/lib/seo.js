import 'server-only';

import { getPublicSiteSettings } from '@/lib/services/site-settings.service';

const DEFAULT_ORIGIN = 'https://bandjluxe.com';

export function getSiteOrigin(settings) {
    const configured = settings?.seo?.canonicalUrl || settings?.general?.websiteUrl || process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_ORIGIN;
    try {
        const url = new URL(configured);
        if (!['http:', 'https:'].includes(url.protocol)) return DEFAULT_ORIGIN;
        return url.origin;
    } catch {
        return DEFAULT_ORIGIN;
    }
}

export function absoluteUrl(path, origin = DEFAULT_ORIGIN) {
    try {
        return new URL(path || '/', origin).toString();
    } catch {
        return new URL('/', DEFAULT_ORIGIN).toString();
    }
}

export function plainText(value = '') {
    return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function truncate(value, limit = 160) {
    const text = plainText(value);
    return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

export function productSeo(product, settings, origin = getSiteOrigin(settings)) {
    const title = truncate(product.seo_title || `${product.name} | ${settings.general.storeName}`, 70);
    const description = truncate(product.meta_description || product.description || `${product.name} available in ${settings.general.storeName}.`, 160);
    const image = product.og_image_url || product.image_url || settings.seo.ogImage;
    let url = absoluteUrl(`/products/${product.slug}`, origin);
    if (product.canonical_url) {
        try {
            const canonical = new URL(product.canonical_url);
            if (canonical.origin === origin) url = absoluteUrl(canonical.pathname, origin);
        } catch { /* Use the generated same-origin canonical URL. */ }
    }
    return { title, description, image, url };
}

export function categorySeo(category, settings, origin = getSiteOrigin(settings)) {
    const title = truncate(category.seo_title || `${category.name} | ${settings.general.storeName}`, 70);
    const description = truncate(category.meta_description || category.description || `Explore ${category.name} at ${settings.general.storeName}.`, 160);
    const image = category.og_image_url || category.background_image_url || settings.seo.ogImage;
    const url = absoluteUrl(`/categories/${category.slug}`, origin);
    return { title, description, image, url };
}

export async function getProductMetadata(slug) {
    const [settings, { getProductBySlug }] = await Promise.all([
        getPublicSiteSettings(),
        import('@/lib/services/product.service'),
    ]);
    const product = await getProductBySlug(slug);
    if (!product) return { title: 'Product not found', robots: { index: false, follow: false } };
    const origin = getSiteOrigin(settings);
    const seo = productSeo(product, settings, origin);
    const defaultKeywords = String(settings.seo.keywords || '').split(',').map((keyword) => keyword.trim()).filter(Boolean);
    return {
        title: { absolute: seo.title },
        description: seo.description,
        keywords: [...new Set([...defaultKeywords, product.focus_keyword].filter(Boolean))],
        alternates: { canonical: seo.url },
        openGraph: { type: 'website', title: seo.title, description: seo.description, url: seo.url, images: seo.image ? [{ url: absoluteUrl(seo.image, origin), alt: product.image_alt || product.name }] : undefined },
        twitter: { card: settings.seo.twitterCard || 'summary_large_image', title: seo.title, description: seo.description, images: seo.image ? [absoluteUrl(seo.image, origin)] : undefined },
        robots: { index: settings.seo.robotsIndex !== false, follow: settings.seo.robotsFollow !== false },
    };
}

export async function getCategoryMetadata(slug) {
    const [settings, { getCategoryBySlug }] = await Promise.all([
        getPublicSiteSettings(),
        import('@/lib/services/category.service'),
    ]);
    const category = await getCategoryBySlug(slug);
    if (!category) return { title: 'Category not found', robots: { index: false, follow: false } };
    const origin = getSiteOrigin(settings);
    const seo = categorySeo(category, settings, origin);
    const defaultKeywords = String(settings.seo.keywords || '').split(',').map((keyword) => keyword.trim()).filter(Boolean);
    return {
        title: { absolute: seo.title },
        description: seo.description,
        keywords: [...new Set([...defaultKeywords, category.focus_keyword].filter(Boolean))],
        alternates: { canonical: seo.url },
        openGraph: { type: 'website', title: seo.title, description: seo.description, url: seo.url, images: seo.image ? [{ url: absoluteUrl(seo.image, origin), alt: category.name }] : undefined },
        twitter: { card: settings.seo.twitterCard || 'summary_large_image', title: seo.title, description: seo.description, images: seo.image ? [absoluteUrl(seo.image, origin)] : undefined },
        robots: { index: settings.seo.robotsIndex !== false, follow: settings.seo.robotsFollow !== false },
    };
}

export function jsonLd(value) {
    return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export async function getSiteMetadata() {
    const settings = await getPublicSiteSettings();
    const origin = getSiteOrigin(settings);
    return { settings, origin };
}

export async function getStaticPageMetadata(path, title, description) {
    const settings = await getPublicSiteSettings();
    const origin = getSiteOrigin(settings);
    const pageTitle = `${title} | ${settings.general.storeName}`;
    const pageDescription = truncate(description || settings.seo.description, 160);
    const image = settings.seo.ogImage ? absoluteUrl(settings.seo.ogImage, origin) : undefined;
    return {
        title: { absolute: pageTitle },
        description: pageDescription,
        alternates: { canonical: absoluteUrl(path, origin) },
        openGraph: { type: 'website', title: pageTitle, description: pageDescription, url: absoluteUrl(path, origin), images: image ? [{ url: image, alt: settings.general.storeName }] : undefined },
        twitter: { card: settings.seo.twitterCard || 'summary_large_image', title: pageTitle, description: pageDescription, images: image ? [image] : undefined },
        robots: { index: settings.seo.robotsIndex !== false, follow: settings.seo.robotsFollow !== false },
    };
}
