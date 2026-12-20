import { notFound } from 'next/navigation';
import ShareButton from '@/components/shared/ShareButton';
import ResponsiveImage from '@/components/ui/ResponsiveImage';
import AddToCartButton from '@/components/store/AddToCartButton';
import EcommerceEvent from '@/components/analytics/EcommerceEvent';
import { formatCurrency } from '@/lib/store-data';
import { getProductBySlug } from '@/lib/services/product.service';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { absoluteUrl, getSiteOrigin, getProductMetadata, jsonLd, productSeo } from '@/lib/seo';

export async function generateMetadata({ params }) {
    const { slug } = await params;
    return getProductMetadata(slug);
}

export default async function ProductDetailPage({ params }) {
    const { slug } = await params;
    const product = await getProductBySlug(slug);
    if (!product) notFound();

    const settings = await getPublicSiteSettings();
    const origin = getSiteOrigin(settings);
    const productUrl = productSeo(product, settings, origin).url;
    const schema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.meta_description || product.description || undefined,
        image: product.image_url ? [absoluteUrl(product.image_url, origin)] : undefined,
        url: productUrl,
        category: product.category_name || undefined,
        offers: {
            '@type': 'Offer',
            url: productUrl,
            priceCurrency: 'KES',
            price: Number(product.price || 0).toFixed(2),
            availability: Number(product.stock || 0) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
        },
        ...(product.rating && product.reviews ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(product.rating.toFixed(2)), reviewCount: product.reviews, bestRating: 5, worstRating: 1 } } : {}),
    };
    const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: origin },
            { '@type': 'ListItem', position: 2, name: 'Products', item: absoluteUrl('/products', origin) },
            { '@type': 'ListItem', position: 3, name: product.name, item: productUrl },
        ],
    };

    return (
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_0.9fr] lg:px-8">
            <EcommerceEvent name="view_item" payload={{ currency: 'KES', value: Number(product.price || 0), items: [{ item_id: product.id, item_name: product.name, item_category: product.category_name || product.category, price: Number(product.price || 0) }] }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd([schema, breadcrumbSchema]) }} />
            <ResponsiveImage src={product.image} alt={product.image_alt} width={1200} height={1400} className="h-[480px] w-full rounded-[2rem] object-cover" />
            <div className="space-y-6">
                <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">{product.badge}</p>
                        <ShareButton type="product" title={product.name} slug={product.slug} />
                    </div>
                    <h1 className="text-4xl font-semibold text-stone-900">{product.name}</h1>
                    <p className="text-lg leading-8 text-stone-600">{product.description}</p>
                </div>
                <div className="rounded-[1.5rem] border border-stone-200 bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between">
                        <p className="text-sm uppercase tracking-[0.2em] text-stone-500">Price</p>
                        <p className="text-3xl font-semibold text-stone-900">{formatCurrency(product.price)}</p>
                    </div>
                    <p className="mt-4 text-sm text-stone-600">In stock: {product.stock} units</p>
                    <div className="mt-6">
                        <AddToCartButton product={product} label="Add to bag" />
                    </div>
                </div>
                <div className="rounded-[1.5rem] border border-stone-200 bg-stone-100 p-6 text-sm leading-7 text-stone-600">
                    <p className="font-semibold text-stone-900">Shipping & delivery</p>
                    <p className="mt-2">Nationwide delivery within 1–3 working days in major towns and cities across Kenya.</p>
                </div>
            </div>
        </div>
    );
}
