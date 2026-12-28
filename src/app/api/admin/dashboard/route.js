import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/services/customer-admin.service';

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const [{ count: products, error: productsError }, { count: orders, error: ordersError }, { count: customers, error: customersError }, { data: revenueData, error: revenueError }] = await Promise.all([
        auth.admin.from('products').select('*', { count: 'exact', head: true }),
        auth.admin.from('orders').select('*', { count: 'exact', head: true }),
        auth.admin.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'customer'),
        auth.admin.from('orders').select('total').eq('payment_status', 'paid'),
    ]);
    const queryError = productsError || ordersError || customersError || revenueError;
    if (queryError) return NextResponse.json({ error: queryError.message || 'Unable to load dashboard metrics.' }, { status: 500 });

    const revenue = (revenueData || []).reduce((sum, item) => sum + Number(item.total || 0), 0);

    return NextResponse.json({
        products,
        orders,
        customers,
        revenue: `KES ${revenue.toLocaleString()}`,
    });
}
