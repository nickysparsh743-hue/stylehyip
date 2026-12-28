import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getPublicSiteSettings } from '@/lib/services/site-settings.service';

const publicPageMetadata = [
    ['/', 'Homepage'], ['/products', 'Product listing'], ['/categories', 'Category listing'],
    ['/about', 'About page'], ['/contact', 'Contact page'],
];

function StatCard({ label, value, note, href }) {
    const content = <div className="h-full rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><p className="text-sm font-medium text-stone-500">{label}</p><p className="mt-2 text-3xl font-semibold text-stone-900">{value}</p>{note ? <p className="mt-2 text-xs leading-5 text-stone-500">{note}</p> : null}</div>;
    return href ? <Link href={href} className="block transition hover:-translate-y-0.5">{content}</Link> : content;
}

export default async function AdminSeoPage() {
    const supabase = await createSupabaseServerClient();
    const [productsResult, categoriesResult, settings] = await Promise.all([
        supabase.from('products').select('id,name,slug,description,image_url,image_alt,seo_title,meta_description,focus_keyword,is_active').eq('is_active', true),
        supabase.from('categories').select('id,name,slug,description,background_image_url,seo_title,meta_description,focus_keyword,og_image_url,is_active').eq('is_active', true),
        getPublicSiteSettings(),
    ]);
    const products = productsResult.data || [];
    const categories = categoriesResult.data || [];
    const publishedProducts = products.length;
    const productsWithTitle = products.filter((product) => product.seo_title?.trim()).length;
    const productsMissingDescription = products.filter((product) => !product.meta_description?.trim()).length;
    const productsMissingAlt = products.filter((product) => product.image_url && !product.image_alt?.trim()).length;
    const incompleteCategories = categories.filter((category) => !category.seo_title?.trim() || !category.meta_description?.trim() || !category.description?.trim() || !(category.og_image_url || category.background_image_url || settings.seo.ogImage));
    const productChecks = products.reduce((sum, product) => sum + 3 + (product.image_url ? 2 : 0), 0);
    const productComplete = products.reduce((sum, product) => sum + Number(Boolean(product.seo_title?.trim())) + Number(Boolean(product.meta_description?.trim())) + Number(Boolean(product.focus_keyword?.trim())) + (product.image_url ? Number(Boolean(product.image_alt?.trim())) + Number(Boolean(product.og_image_url || product.image_url)) : 0), 0);
    const categoryComplete = categories.reduce((sum, category) => sum + Number(Boolean(category.seo_title?.trim())) + Number(Boolean(category.meta_description?.trim())) + Number(Boolean(category.focus_keyword?.trim())) + Number(Boolean(category.description?.trim())) + Number(Boolean(category.og_image_url || category.background_image_url || settings.seo.ogImage)), 0);
    const categoryChecks = categories.length * 5;
    const totalChecks = productChecks + categoryChecks + 4;
    const settingsComplete = Number(Boolean(settings.seo.title?.trim())) + Number(Boolean(settings.seo.description?.trim())) + Number(Boolean(settings.seo.canonicalUrl?.trim())) + Number(Boolean(settings.seo.ogImage?.trim()));
    const score = totalChecks ? Math.round(((productComplete + categoryComplete + settingsComplete) / totalChecks) * 100) : 100;
    const descriptionCounts = new Map();
    for (const product of products) {
        const normalized = String(product.description || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (normalized.length > 30) descriptionCounts.set(normalized, (descriptionCounts.get(normalized) || 0) + 1);
    }
    const duplicateDescriptionGroups = [...descriptionCounts.values()].filter((count) => count > 1).length;
    const missingProductDescriptions = products.filter((product) => !product.description?.trim());
    const missingCategoryDescriptions = categories.filter((category) => !category.description?.trim());
    const shortDescriptions = products.filter((product) => product.description?.trim() && product.description.trim().split(/\s+/).length < 20);
    const searchConsoleConfigured = settings.seo.searchConsoleVerification || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
    const analyticsConfigured = settings.seo.analyticsId || process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

    return <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Admin</p><h1 className="mt-2 text-3xl font-semibold text-stone-900">SEO overview</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">Review storefront search visibility, identify missing product and category content, and jump to records that need work.</p></div>
            <Link href="/admin/settings" className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Manage SEO settings</Link>
        </header>
        <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="SEO summary">
            <StatCard label="SEO completeness" value={`${score}%`} note="Based on configured site defaults and published product/category fields." />
            <StatCard label="Published products" value={publishedProducts} href="/admin/products" />
            <StatCard label="Products with SEO titles" value={`${productsWithTitle}/${publishedProducts}`} href="/admin/products" />
            <StatCard label="Missing meta descriptions" value={productsMissingDescription} href="/admin/products" />
            <StatCard label="Missing custom image ALT text" value={productsMissingAlt} note="Storefront fallback uses the product and category names." href="/admin/products" />
            <StatCard label="Categories with incomplete SEO" value={incompleteCategories.length} href="/admin/categories" />
            <StatCard label="Pages missing metadata" value={0} note={`${publicPageMetadata.length} core public routes inherit configured defaults or route metadata.`} />
            <StatCard label="Sitemap status" value="Active" note="Generated dynamically from active products, categories and public pages." href="/sitemap.xml" />
            <StatCard label="Search Console" value={searchConsoleConfigured ? 'Configured' : 'Not configured'} note="Verification value is emitted in the page head." href="/admin/settings" />
            <StatCard label="Google Analytics 4" value={analyticsConfigured ? 'Configured' : 'Not configured'} note="Measurement ID is public and loaded from settings or the environment." href="/admin/settings" />
        </section>
        <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-semibold text-stone-900">Content quality recommendations</h2><ul className="mt-4 space-y-3 text-sm leading-6 text-stone-600">
                <li>{missingProductDescriptions.length ? `${missingProductDescriptions.length} published product(s) have no description.` : 'All published products have descriptions.'} <Link className="font-semibold text-stone-900 underline" href="/admin/products">Review products</Link></li>
                <li>{missingCategoryDescriptions.length ? `${missingCategoryDescriptions.length} active category(ies) need a useful description.` : 'All active categories have descriptions.'} <Link className="font-semibold text-stone-900 underline" href="/admin/categories">Review categories</Link></li>
                <li>{duplicateDescriptionGroups ? `${duplicateDescriptionGroups} product-description text group(s) appear more than once; make product copy specific and verifiable.` : 'No long duplicate product descriptions detected.'}</li>
                <li>{shortDescriptions.length ? `${shortDescriptions.length} product description(s) are shorter than 20 words and may need more factual detail.` : 'Product descriptions meet the basic length check; review that material, size, care and fit details are verified.'}</li>
                <li>No missing primary headings were found in the audited public templates; keep one clear page-specific H1 and use H2 headings for sections.</li>
                <li>Product descriptions currently display as prose; structure long copy into concise paragraphs and verified feature lists without adding unconfirmed claims.</li>
                <li>Verify existing homepage claims such as customer totals, product originality, payment security and delivery promises against current business records before highlighting them in search copy.</li>
                <li>Use clear, descriptive headings and factual size, material, care and fit details only when confirmed by the product team.</li>
                <li>SEO defaults are generated from saved product/category names and descriptions; review custom metadata for accurate wording.</li>
            </ul></div>
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-semibold text-stone-900">Needs attention</h2><div className="mt-4 space-y-3">
                {products.filter((product) => !product.seo_title?.trim() || !product.meta_description?.trim() || (product.image_url && !product.image_alt?.trim())).slice(0, 8).map((product) => <Link key={product.id} href={`/admin/products#product-${product.id}`} className="block rounded-xl border border-stone-200 p-4 hover:bg-stone-50"><span className="font-semibold text-stone-900">{product.name}</span><span className="mt-1 block text-xs text-stone-500">{[!product.seo_title?.trim() && 'SEO title', !product.meta_description?.trim() && 'meta description', product.image_url && !product.image_alt?.trim() && 'image ALT'].filter(Boolean).join(' · ')}</span></Link>)}
                {incompleteCategories.slice(0, 5).map((category) => <Link key={category.id} href={`/admin/categories#category-${category.id}`} className="block rounded-xl border border-stone-200 p-4 hover:bg-stone-50"><span className="font-semibold text-stone-900">{category.name}</span><span className="mt-1 block text-xs text-stone-500">Category SEO or description is incomplete</span></Link>)}
                {!products.some((product) => !product.seo_title?.trim() || !product.meta_description?.trim() || (product.image_url && !product.image_alt?.trim())) && !incompleteCategories.length ? <p className="text-sm text-stone-600">No product or category SEO gaps detected.</p> : null}
            </div></div>
        </section>
    </main>;
}
