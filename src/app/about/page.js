import Link from 'next/link';
import ResponsiveImage from '@/components/ui/ResponsiveImage';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { absoluteUrl, getSiteOrigin, getStaticPageMetadata, plainText, truncate } from '@/lib/seo';
import { sanitizeLegalContent } from '@/lib/security/sanitize-legal-content.mjs';

export async function generateMetadata() {
    const settings = await getPublicSiteSettings();
    const about = settings.about || {};
    const title = about.title || `About ${settings.general.storeName}`;
    const description = truncate(plainText(about.description || about.subtitle) || settings.general.description || `Learn more about ${settings.general.storeName}.`, 160);
    const metadata = await getStaticPageMetadata('/about', title, description);
    const origin = getSiteOrigin(settings);
    const image = about.image ? absoluteUrl(about.image, origin) : undefined;
    return {
        ...metadata,
        robots: about.published === true ? metadata.robots : { ...metadata.robots, index: false },
        openGraph: { ...metadata.openGraph, images: image ? [{ url: image, alt: about.imageAlt || title }] : metadata.openGraph?.images },
        twitter: { ...metadata.twitter, images: image ? [image] : metadata.twitter?.images },
    };
}

export default async function AboutPage() {
    const settings = await getPublicSiteSettings();
    const about = settings.about || {};
    const published = about.published !== false;
    const description = sanitizeLegalContent(about.description);
    const mission = sanitizeLegalContent(about.mission);
    const vision = sanitizeLegalContent(about.vision);
    const values = String(about.values || '').split(',').map((value) => value.trim()).filter(Boolean);
    const sections = (about.sections || []).filter((section) => section && (section.title || section.content));

    if (!published) {
        return <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">{settings.general.storeName}</p><h1 className="mt-3 text-3xl font-semibold text-stone-900">About Us</h1><p className="mt-4 text-stone-600">Our story is being prepared. Please check back soon.</p><Link href="/products" className="mt-6 inline-flex rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Explore the collection</Link></div>;
    }

    const hasContent = Boolean(description || mission || vision || values.length || sections.length || about.title || about.subtitle);
    if (!hasContent) {
        return <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20"><h1 className="text-3xl font-semibold text-stone-900">About {settings.general.storeName}</h1><p className="mt-4 text-stone-600">Our story is being updated. Please check back soon.</p></div>;
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className={`grid items-start gap-8 lg:gap-12 ${about.image ? 'lg:grid-cols-[0.95fr_1.05fr]' : ''}`}>
                <div className="min-w-0 space-y-5">
                    {about.eyebrow ? <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">{about.eyebrow}</p> : null}
                    <h1 className="break-words text-3xl font-semibold text-stone-900 sm:text-4xl lg:text-5xl">{about.title || `About ${settings.general.storeName}`}</h1>
                    {about.subtitle ? <p className="text-lg leading-8 text-stone-600">{about.subtitle}</p> : null}
                    {description ? <article className="prose prose-stone max-w-none break-words leading-8" dangerouslySetInnerHTML={{ __html: description }} /> : null}
                    <Link href="/products" className="inline-flex min-h-11 items-center rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-700">Explore the collection</Link>
                </div>
                {about.image ? <div className="overflow-hidden rounded-[2rem] border border-stone-200 bg-white shadow-sm"><ResponsiveImage src={about.image} alt={about.imageAlt || `${settings.general.storeName} story`} width={1200} height={900} className="h-auto max-h-[560px] w-full object-cover" /></div> : null}
            </div>

            {(mission || vision || values.length) ? <div className="mt-12 grid gap-4 md:grid-cols-3">{mission ? <article className="rounded-2xl border border-stone-200 bg-white p-6"><h2 className="text-xl font-semibold text-stone-900">Mission</h2><div className="prose mt-3 max-w-none text-sm leading-7 text-stone-600" dangerouslySetInnerHTML={{ __html: mission }} /></article> : null}{vision ? <article className="rounded-2xl border border-stone-200 bg-white p-6"><h2 className="text-xl font-semibold text-stone-900">Vision</h2><div className="prose mt-3 max-w-none text-sm leading-7 text-stone-600" dangerouslySetInnerHTML={{ __html: vision }} /></article> : null}{values.length ? <article className="rounded-2xl border border-stone-200 bg-white p-6"><h2 className="text-xl font-semibold text-stone-900">Values</h2><ul className="mt-3 space-y-2 text-sm text-stone-600">{values.map((value, index) => <li key={`${value}-${index}`} className="flex gap-2"><span aria-hidden="true" className="text-amber-500">•</span>{value}</li>)}</ul></article> : null}</div> : null}

            {sections.length ? <div className="mt-12 space-y-8">{sections.map((section, index) => <section key={`${section.title}-${index}`} className={`grid items-center gap-6 rounded-[2rem] border border-stone-200 bg-white p-5 sm:p-8 ${section.image ? 'md:grid-cols-2' : ''}`}><div><h2 className="text-2xl font-semibold text-stone-900">{section.title}</h2>{section.content ? <article className="prose prose-stone mt-4 max-w-none leading-8" dangerouslySetInnerHTML={{ __html: sanitizeLegalContent(section.content) }} /> : null}</div>{section.image ? <ResponsiveImage src={section.image} alt={section.imageAlt || section.title || 'About BanjLuxe'} width={900} height={600} className="h-auto max-h-96 w-full rounded-2xl object-cover" /> : null}</section>)}</div> : null}
        </div>
    );
}
