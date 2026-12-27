import Link from 'next/link';
import ResponsiveImage from '@/components/ui/ResponsiveImage';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { absoluteUrl, getSiteOrigin, getStaticPageMetadata, plainText, truncate } from '@/lib/seo';
import { sanitizeLegalContent } from '@/lib/security/sanitize-legal-content.mjs';

export async function generateMetadata() {
    const settings = await getPublicSiteSettings();
    const about = settings.about || {};
    const title = about.title || `About ${settings.general.storeName}`;
    const description = truncate(plainText(about.intro || about.content) || settings.general.description || `Learn more about ${settings.general.storeName}.`, 160);
    const metadata = await getStaticPageMetadata('/about', title, description);
    const origin = getSiteOrigin(settings);
    const image = about.image ? absoluteUrl(about.image, origin) : undefined;
    const hasPublishedContent = about.published === true && Boolean(String(about.intro || '').trim() || plainText(about.content).trim());
    return {
        ...metadata,
        robots: hasPublishedContent ? metadata.robots : { ...metadata.robots, index: false },
        openGraph: { ...metadata.openGraph, images: image ? [{ url: image, alt: about.imageAlt || title }] : metadata.openGraph?.images },
        twitter: { ...metadata.twitter, images: image ? [image] : metadata.twitter?.images },
    };
}

export default async function AboutPage() {
    const settings = await getPublicSiteSettings();
    const about = settings.about || {};
    const published = about.published === true;
    const safeContent = sanitizeLegalContent(about.content);
    const hasContent = Boolean(String(about.intro || '').trim() || safeContent.trim());
    const storeName = settings.general.storeName;

    return (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            {published && hasContent ? <div className={`grid items-start gap-8 lg:gap-12 ${about.image ? 'lg:grid-cols-[0.95fr_1.05fr]' : ''}`}>
                <div className="min-w-0 space-y-5">
                    {about.eyebrow ? <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">{about.eyebrow}</p> : null}
                    <h1 className="break-words text-3xl font-semibold text-stone-900 sm:text-4xl lg:text-5xl">{about.title || `About ${storeName}`}</h1>
                    {about.intro ? <p className="whitespace-pre-wrap text-lg leading-8 text-stone-600">{about.intro}</p> : null}
                    {safeContent ? <article className="prose prose-stone max-w-none break-words leading-8 [&_a]:underline [&_img]:h-auto [&_img]:max-w-full" dangerouslySetInnerHTML={{ __html: safeContent }} /> : null}
                    <Link href="/products" className="inline-flex min-h-11 items-center rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-700">Explore the collection</Link>
                </div>
                {about.image ? <div className="min-w-0 overflow-hidden rounded-[1.5rem] border border-stone-200 bg-white shadow-sm sm:rounded-[2rem]">
                    <ResponsiveImage src={about.image} alt={about.imageAlt || `${storeName} story`} width={1200} height={900} className="h-auto max-h-[560px] w-full object-cover" />
                </div> : null}
            </div> : <div className="mx-auto max-w-3xl py-12 text-center sm:py-16">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">{storeName}</p>
                <h1 className="mt-3 text-3xl font-semibold text-stone-900 sm:text-4xl">About Us</h1>
                <p className="mt-4 text-base leading-7 text-stone-600">{published ? 'Our story is being updated. Please check back soon.' : 'Our About Us information is being prepared. Please check back soon.'}</p>
                <Link href="/products" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Explore the collection</Link>
            </div>
            }
        </div>
    );
}
