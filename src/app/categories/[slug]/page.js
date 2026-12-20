import { notFound } from 'next/navigation';
import ProductCard from '@/components/store/ProductCard';
import ShareButton from '@/components/shared/ShareButton';
import { getCategoryBySlug } from '@/lib/services/category.service';
import { getProducts } from '@/lib/services/product.service';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';
import { absoluteUrl, getSiteOrigin, getCategoryMetadata, jsonLd } from '@/lib/seo';

export async function generateMetadata({ params }) {
    const { slug } = await params;
    return getCategoryMetadata(slug);
}

export default async function CategoryPage({ params }) {
    const { slug } = await params;
    const category = await getCategoryBySlug(slug);

    if (!category) notFound();

    const categoryProducts = await getProducts({ categorySlug: category.slug });
    const settings = await getPublicSiteSettings();
    const origin = getSiteOrigin(settings);
    const categoryUrl = absoluteUrl(`/categories/${category.slug}`, origin);
    const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: origin },
            { '@type': 'ListItem', position: 2, name: 'Categories', item: absoluteUrl('/categories', origin) },
            { '@type': 'ListItem', position: 3, name: category.name, item: categoryUrl },
        ],
    };

    return (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbSchema) }} />
            <div className="mb-8 flex flex-col gap-4 rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Category</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">{category.name}</h1>
                    <p className="mt-3 max-w-2xl text-base leading-7 text-stone-600">{category.description}</p>
                </div>
                <ShareButton type="category" title={category.name} slug={category.slug} />
            </div>
            <div className="grid gap-4 grid-cols-3 sm:grid-cols-3 lg:grid-cols-4">
                {categoryProducts.length > 0 ? (
                    categoryProducts.map((product) => (
                        <ProductCard key={product.id} product={product} />
                    ))
                ) : (
                    <div className="col-span-full text-center py-10">
                        <p className="text-stone-600">No products in this category yet.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
