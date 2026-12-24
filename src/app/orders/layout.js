import { requireActiveAccount } from '@/lib/auth/require-active-account';

export const metadata = { robots: { index: false, follow: false, noarchive: true } };

export default async function OrdersLayout({ children }) {
    await requireActiveAccount('/orders');
    return children;
}
