import { Inter, Poppins } from 'next/font/google';
import './globals.css';
import ClientShell from '@/components/layout/ClientShell';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import Script from 'next/script';
import { absoluteUrl, getSiteOrigin, jsonLd } from '@/lib/seo';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
});

export async function generateMetadata() {
  const settings = await getPublicSiteSettings();
  const origin = getSiteOrigin(settings);
  const metadata = {
    metadataBase: new URL(origin),
    title: { default: settings.seo.title, template: `%s | ${settings.general.storeName}` },
    description: settings.seo.description,
    keywords: settings.seo.keywords ? settings.seo.keywords.split(',').map((value) => value.trim()).filter(Boolean) : [],
    authors: settings.seo.author ? [{ name: settings.seo.author }] : undefined,
    alternates: { canonical: '/' },
    robots: { index: settings.seo.robotsIndex !== false, follow: settings.seo.robotsFollow !== false },
    openGraph: {
      title: settings.seo.ogTitle || settings.seo.title,
      description: settings.seo.ogDescription || settings.seo.description,
      url: origin,
      images: settings.seo.ogImage ? [{ url: absoluteUrl(settings.seo.ogImage, origin), alt: settings.seo.ogTitle || settings.general.storeName }] : undefined,
      type: 'website', locale: 'en_KE', siteName: settings.general.storeName,
    },
    twitter: {
      card: settings.seo.twitterCard || 'summary_large_image',
      title: settings.seo.ogTitle || settings.seo.title,
      description: settings.seo.ogDescription || settings.seo.description,
      images: settings.seo.ogImage ? [absoluteUrl(settings.seo.ogImage, origin)] : undefined,
    },
  };
  const searchConsoleVerification = settings.seo.searchConsoleVerification || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
  if (searchConsoleVerification) metadata.other = { 'google-site-verification': searchConsoleVerification };
  if (settings.general.favicon) metadata.icons = { icon: settings.general.favicon };
  return metadata;
}

export default async function RootLayout({ children }) {
  const settings = await getPublicSiteSettings();
  const analyticsId = settings.seo.analyticsId || process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const origin = getSiteOrigin(settings);
  const structuredData = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: settings.general.storeName, url: origin, logo: settings.general.storeLogo ? absoluteUrl(settings.general.storeLogo, origin) : undefined, email: settings.contact.businessEmail || undefined, telephone: settings.contact.businessPhone || undefined, sameAs: Object.values(settings.social).filter((value) => typeof value === 'string' && /^https:\/\//i.test(value)) },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: settings.general.storeName, url: origin, description: settings.seo.description, inLanguage: 'en-KE' },
  ];
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${poppins.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#F8F9FA] text-black">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />
        {analyticsId ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsId)}`} strategy="afterInteractive" />
            <Script id="google-analytics" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(analyticsId)})`}</Script>
          </>
        ) : null}
        <ClientShell siteSettings={settings}>{children}</ClientShell>
      </body>
    </html>
  );
}
