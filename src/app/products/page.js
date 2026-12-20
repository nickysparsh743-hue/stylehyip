import ShopPage from '../shop/page';
import { getStaticPageMetadata } from '@/lib/seo';

export async function generateMetadata() {
    return getStaticPageMetadata('/products', 'Shop products', 'Browse the latest fashion products and accessories available at Step Into Style.');
}

export default function ProductsPage() {
    return <ShopPage />;
}
