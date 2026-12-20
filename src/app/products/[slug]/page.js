import ProductDetailPage from '../../product/[slug]/page';
import { getProductMetadata } from '@/lib/seo';

export async function generateMetadata({ params }) {
    const { slug } = await params;
    return getProductMetadata(slug);
}

export default function ProductsSlugPage(props) {
    return <ProductDetailPage {...props} />;
}
