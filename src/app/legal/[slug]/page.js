import { notFound } from 'next/navigation';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { getStaticPageMetadata, plainText, truncate } from '@/lib/seo';
import { sanitizeLegalContent } from '@/lib/security/sanitize-legal-content.mjs';

const pages = {
    privacy: ['privacyPolicy', 'Privacy Policy'],
    terms: ['termsAndConditions', 'Terms and Conditions'],
    returns: ['returnPolicy', 'Return and Refund Policy'],
    shipping: ['shippingPolicy', 'Shipping and Delivery Policy'],
    cancellation: ['cancellationPolicy', 'Cancellation Policy'],
    cookies: ['cookiePolicy', 'Cookie Policy'],
};

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const page = pages[slug];
    if (!page) return { title: 'Page not found', robots: { index: false, follow: false } };
    const settings = await getPublicSiteSettings();
    const content = String(settings.legal?.[page[0]] || '').trim();
    const description = truncate(plainText(content) || `${page[1]} for ${settings.general.storeName} customers.`, 160);
    const metadata = await getStaticPageMetadata(`/legal/${slug}`, page[1], description);
    return content ? metadata : { ...metadata, robots: { index: false, follow: false } };
}

export default async function LegalPage({ params }) {
    const { slug } = await params;
    const page = pages[slug];
    if (!page) notFound();

    const settings = await getPublicSiteSettings();
    const content = String(settings.legal?.[page[0]] || '').trim();
    const safeContent = sanitizeLegalContent(content);

    return (
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <h1 className="break-words text-3xl font-semibold text-stone-900 sm:text-4xl">{page[1]}</h1>
            {safeContent ? (
                <article className="prose prose-stone mt-8 max-w-none break-words leading-8 [&_a]:break-words [&_table]:block [&_table]:overflow-x-auto [&_table]:whitespace-normal" dangerouslySetInnerHTML={{ __html: safeContent }} />
            ) : (
                <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center"><p className="text-stone-600">This document has not been published yet.</p></div>
            )}
        </div>
    );
}
