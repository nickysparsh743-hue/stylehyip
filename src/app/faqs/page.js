import Link from 'next/link';
import FaqAccordion from '@/components/shared/FaqAccordion';
import { getPublicSupportFaqs } from '@/lib/services/support.service';
import { getSiteOrigin, getStaticPageMetadata, jsonLd, absoluteUrl } from '@/lib/seo';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';

export async function generateMetadata() {
    const settings = await getPublicSiteSettings();
    return getStaticPageMetadata('/faqs', 'Frequently Asked Questions', `Answers to common questions about ${settings.general.storeName} orders, payments, delivery, products, and accounts.`);
}

export default async function FrequentlyAskedQuestionsPage() {
    const [faqs, settings] = await Promise.all([getPublicSupportFaqs(), getPublicSiteSettings()]);
    const origin = getSiteOrigin(settings);
    const structuredData = faqs.length ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        url: absoluteUrl('/faqs', origin),
        mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer || 'Please contact our support team for current information about this question.' },
        })),
    } : null;

    return (
        <main className="min-h-[60vh] bg-[#f8f9fa]">
            {structuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} /> : null}
            <header className="bg-stone-950 text-white">
                <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
                    <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-300">Customer care</p>
                    <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Frequently Asked Questions</h1>
                    <p className="mt-4 max-w-2xl text-sm leading-7 text-stone-300 sm:text-base">Find answers to common questions about orders, payments, delivery, products, and your account.</p>
                </div>
            </header>
            <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
                {faqs.length ? <FaqAccordion faqs={faqs} idPrefix="all-faq" /> : <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center"><h2 className="text-lg font-semibold text-stone-900">FAQs are being prepared</h2><p className="mt-2 text-sm leading-6 text-stone-600">Please contact us if you need help with an order or product.</p></div>}
                <p className="mt-8 text-center text-sm text-stone-600">Still need help? <Link href="/contact" className="font-semibold text-stone-900 underline underline-offset-4">Contact our support team</Link>.</p>
            </div>
        </main>
    );
}
