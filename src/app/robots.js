import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { absoluteUrl, getSiteOrigin } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function robots() {
    const settings = await getPublicSiteSettings();
    const origin = getSiteOrigin(settings);

    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/admin/', '/api/', '/checkout/', '/cart/', '/orders/', '/profile/', '/notifications/'],
        },
        sitemap: absoluteUrl('/sitemap.xml', origin),
    };
}
