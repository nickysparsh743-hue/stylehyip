import SupportContactHub from '@/components/shared/SupportContactHub';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { getPublicSupportFaqs } from '@/lib/services/support.service';
import { getSiteOrigin, getStaticPageMetadata, jsonLd, absoluteUrl } from '@/lib/seo';

export async function generateMetadata() {
    return getStaticPageMetadata('/contact', 'Contact & Help Center', 'Contact Step Into Style, explore delivery information, or find answers to common order, payment, product, and account questions.');
}

export default async function ContactPage() {
    const [settings, faqs] = await Promise.all([getPublicSiteSettings(), getPublicSupportFaqs()]);
    const origin = getSiteOrigin(settings);
    const faqSchema = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer || 'Please contact our support team for current information about this question.' },
        })),
        url: absoluteUrl('/contact#help-center', origin),
    };

    return <>
        {faqs.length ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqSchema) }} /> : null}
        <SupportContactHub settings={settings} faqs={faqs} />
    </>;
}
