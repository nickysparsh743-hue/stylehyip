import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/services/customer-admin.service';

function parseDate(value, fallback) {
    if (!value) return fallback;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return null;
    return date;
}

function percentChange(current, previous) {
    if (!Number.isFinite(previous) || previous === 0) return null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
}

async function fetchAll(queryFactory) {
    const pageSize = 1000;
    let from = 0;
    const rows = [];
    for (; ;) {
        const { data, error } = await queryFactory().range(from, from + pageSize - 1);
        if (error) throw error;
        const batch = data || [];
        rows.push(...batch);
        if (batch.length < pageSize) break;
        from += pageSize;
    }
    return rows;
}

function groupByDay(rows, start, end) {
    const map = new Map();
    for (let cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
        map.set(cursor.toISOString().slice(0, 10), { date: cursor.toISOString().slice(0, 10), revenue: 0, orders: 0 });
    }
    for (const order of rows) {
        const key = new Date(order.created_at).toISOString().slice(0, 10);
        if (map.has(key)) {
            const item = map.get(key);
            item.revenue += Number(order.total || 0);
            item.orders += 1;
        }
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const search = new URL(request.url).searchParams;
    const preset = String(search.get('preset') || '').trim();
    let end = parseDate(search.get('end'), new Date());
    let start;
    const now = new Date();
    if (search.get('start') && search.get('end')) {
        start = parseDate(search.get('start'), null);
    } else if (preset === 'yesterday') {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
        end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    } else if (preset === 'month') {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    } else if (preset === 'last-month') {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
        end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    } else if (preset === 'year') {
        start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    } else {
        const duration = Math.max(1, Math.min(365, Number(search.get('days') || 30)));
        start = parseDate(search.get('start'), new Date(end.getTime() - (duration - 1) * 86400000));
    }
    if (!end) end = now;
    if (start > end) return NextResponse.json({ error: 'A valid start and end date range is required.' }, { status: 400 });

    const startIso = start.toISOString();
    const endIso = end.toISOString();
    const periodMs = end.getTime() - start.getTime();
    const previousEnd = new Date(start.getTime() - 1);
    const previousStart = new Date(previousEnd.getTime() - periodMs);

    const productFilter = String(search.get('product') || '').trim();
    const categoryFilter = String(search.get('category') || '').trim();
    const paymentFilter = String(search.get('paymentMethod') || '').trim();
    const statusFilter = String(search.get('status') || '').trim();

    try {
        const [ordersCurrent, ordersPrevious, paymentsCurrent, profilesAll, profilesAtStart, profilesCurrent, profilesPrevious, products, inventory, events] = await Promise.all([
            fetchAll(() => auth.admin.from('orders').select('id,user_id,order_reference,customer_name,status,payment_status,total,created_at,order_items(id,product_id,product_name,quantity,unit_price,subtotal,product:products(id,name,slug,category_id,categories(name)))').gte('created_at', startIso).lte('created_at', endIso).order('created_at', { ascending: false })),
            fetchAll(() => auth.admin.from('orders').select('id,user_id,status,payment_status,total,created_at').gte('created_at', previousStart.toISOString()).lte('created_at', previousEnd.toISOString()).order('created_at', { ascending: false })),
            fetchAll(() => auth.admin.from('payments').select('id,order_id,provider,payment_method,status,amount,manual_reference,created_at,updated_at').gte('created_at', startIso).lte('created_at', endIso).order('created_at', { ascending: false })),
            fetchAll(() => auth.admin.from('profiles').select('id,full_name,created_at,last_login_at,role').eq('role', 'customer').lte('created_at', endIso)),
            fetchAll(() => auth.admin.from('profiles').select('id,created_at').eq('role', 'customer').lt('created_at', startIso)),
            fetchAll(() => auth.admin.from('profiles').select('id,full_name,created_at,last_login_at,role').eq('role', 'customer').gte('created_at', startIso).lte('created_at', endIso)),
            fetchAll(() => auth.admin.from('profiles').select('id,created_at').eq('role', 'customer').gte('created_at', previousStart.toISOString()).lte('created_at', previousEnd.toISOString())),
            fetchAll(() => auth.admin.from('products').select('id,name,slug,price,stock,is_active,category_id,categories(name)').order('name')),
            fetchAll(() => auth.admin.from('inventory').select('id,product_id,stock,low_stock_threshold,updated_at').order('stock', { ascending: true })),
            fetchAll(() => auth.admin.from('analytics_events').select('id,event_name,session_id,page_path,product_id,order_id,category_id,payment_method,value,quantity,created_at').gte('created_at', startIso).lte('created_at', endIso).order('created_at', { ascending: false })).catch((eventError) => {
                if (eventError?.code === 'PGRST205' || /analytics_events|does not exist|relation .* does not exist/i.test(eventError?.message || '')) return [];
                throw eventError;
            }),
        ]);

        const filteredOrdersCurrent = ordersCurrent.filter((order) => {
            if (statusFilter && order.status !== statusFilter) return false;
            if (productFilter) return (order.order_items || []).some((item) => String(item.product_id || item.product?.id) === productFilter || String(item.product_name || item.product?.name) === productFilter);
            if (categoryFilter) return (order.order_items || []).some((item) => String(item.product?.category_id || '') === categoryFilter || String(item.product?.categories?.name || '') === categoryFilter);
            return true;
        });
        const filteredOrdersPrevious = ordersPrevious.filter((order) => {
            if (statusFilter && order.status !== statusFilter) return false;
            return true;
        });
        const filteredPayments = paymentsCurrent.filter((payment) => {
            if (paymentFilter && (payment.payment_method || payment.provider) !== paymentFilter) return false;
            return true;
        });
        const paidCurrent = filteredOrdersCurrent.filter((order) => order.payment_status === 'paid' && !['cancelled', 'refunded'].includes(order.status));
        const paidPrevious = filteredOrdersPrevious.filter((order) => order.payment_status === 'paid' && !['cancelled', 'refunded'].includes(order.status));
        const revenue = paidCurrent.reduce((sum, order) => sum + Number(order.total || 0), 0);
        const previousRevenue = paidPrevious.reduce((sum, order) => sum + Number(order.total || 0), 0);
        const averageOrderValue = paidCurrent.length ? Math.round(revenue / paidCurrent.length) : 0;
        const previousAverageOrderValue = paidPrevious.length ? Math.round(previousRevenue / paidPrevious.length) : 0;

        const paidOrderIds = new Set(paidCurrent.map((order) => order.id));
        const productMap = new Map();
        const categoryMap = new Map();
        for (const order of paidCurrent) {
            for (const item of order.order_items || []) {
                if (!paidOrderIds.has(order.id)) continue;
                const quantity = Number(item.quantity || 0);
                const subtotal = Number(item.subtotal ?? (item.unit_price * quantity));
                const productName = item.product_name || item.product?.name || 'Unknown product';
                const productId = item.product_id || item.product?.id || productName;
                const currentProduct = productMap.get(productId) || { id: productId, name: productName, units: 0, revenue: 0 };
                currentProduct.units += quantity;
                currentProduct.revenue += subtotal;
                productMap.set(productId, currentProduct);

                const categoryName = item.product?.categories?.name || 'Uncategorized';
                const currentCategory = categoryMap.get(categoryName) || { name: categoryName, revenue: 0, units: 0 };
                currentCategory.revenue += subtotal;
                currentCategory.units += quantity;
                categoryMap.set(categoryName, currentCategory);
            }
        }

        const productRows = [...productMap.values()].sort((a, b) => b.revenue - a.revenue);
        const categoryRows = [...categoryMap.values()].sort((a, b) => b.revenue - a.revenue);

        const customerSpend = new Map();
        for (const order of paidCurrent) {
            if (!order.user_id) continue;
            customerSpend.set(order.user_id, (customerSpend.get(order.user_id) || 0) + Number(order.total || 0));
        }
        const userPaidCounts = new Map();
        for (const order of paidCurrent) {
            if (order.user_id) userPaidCounts.set(order.user_id, (userPaidCounts.get(order.user_id) || 0) + 1);
        }

        const profileIds = new Set(profilesCurrent.map((profile) => profile.id));
        const spendRows = [...customerSpend.entries()].map(([userId, spend]) => {
            const profile = profilesCurrent.find((item) => item.id === userId);
            return { id: userId, name: profile?.full_name || 'Registered customer', orders: userPaidCounts.get(userId) || 0, spend };
        }).sort((a, b) => b.spend - a.spend).slice(0, 10);

        const successfulPayments = filteredPayments.filter((payment) => ['paid', 'successful'].includes(payment.status)).length;
        const pendingPayments = filteredPayments.filter((payment) => ['pending', 'awaiting_manual_verification', 'no_response'].includes(payment.status)).length;
        const failedPayments = filteredPayments.filter((payment) => ['failed', 'cancelled', 'refunded', 'unpaid'].includes(payment.status)).length;
        const reconciledPaymentIds = new Set(filteredPayments.filter((payment) => ['paid', 'successful'].includes(payment.status)).map((payment) => payment.order_id));
        const paymentDistribution = ['paid', 'successful', 'pending', 'awaiting_manual_verification', 'no_response', 'failed', 'cancelled', 'refunded', 'unpaid'].map((status) => ({
            name: status.replaceAll('_', ' '),
            value: filteredPayments.filter((payment) => payment.status === status).length,
        })).filter((item) => item.value > 0);

        const successfulPaymentRevenue = filteredPayments.filter((payment) => ['paid', 'successful'].includes(payment.status)).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
        const paymentMethodMap = new Map();
        for (const payment of filteredPayments) {
            if (!['paid', 'successful'].includes(payment.status)) continue;
            const method = payment.payment_method || payment.provider || 'Other';
            const current = paymentMethodMap.get(method) || { name: method === 'mpesa' ? 'M-Pesa' : method, revenue: 0, count: 0 };
            current.revenue += Number(payment.amount || 0);
            current.count += 1;
            paymentMethodMap.set(method, current);
        }

        const inventoryByProduct = inventory.map((row) => {
            const product = products.find((item) => item.id === row.product_id);
            return { id: row.product_id, name: product?.name || 'Unknown product', category: product?.categories?.name || 'Uncategorized', stock: Number(row.stock || 0), threshold: Number(row.low_stock_threshold || 5), isActive: product?.is_active !== false };
        });
        const inventoryStockRows = inventoryByProduct.map((item) => ({ name: item.category, stock: item.stock })).reduce((rows, item) => {
            const found = rows.find((row) => row.name === item.name);
            if (found) found.stock += item.stock;
            else rows.push({ ...item });
            return rows;
        }, []);

        const eventCounts = Object.fromEntries(['page_view', 'product_view', 'add_to_cart', 'remove_from_cart', 'checkout_initiated', 'payment_initiated', 'purchase'].map((name) => [name, events.filter((event) => event.event_name === name).length]));
        const uniqueSessions = new Set(events.filter((event) => event.session_id).map((event) => event.session_id)).size;
        const funnel = ['page_view', 'product_view', 'add_to_cart', 'checkout_initiated', 'payment_initiated', 'purchase'].map((name) => ({ name: name.replaceAll('_', ' '), value: eventCounts[name] }));

        const lowStock = inventoryByProduct.filter((item) => item.isActive && item.stock > 0 && item.stock <= item.threshold);
        const outOfStock = inventoryByProduct.filter((item) => item.isActive && item.stock <= 0);
        const registeredCustomers = profilesCurrent.length;
        const repeatCustomers = [...userPaidCounts.values()].filter((count) => count > 1).length;

        return NextResponse.json({
            range: { start: startIso, end: endIso, previousStart: previousStart.toISOString(), previousEnd: previousEnd.toISOString() },
            summary: {
                revenue, previousRevenue, revenueChange: percentChange(revenue, previousRevenue),
                orders: paidCurrent.length, previousOrders: paidPrevious.length, ordersChange: percentChange(paidCurrent.length, paidPrevious.length),
                customers: profilesAll.length, previousCustomers: profilesAtStart.length, customersChange: percentChange(profilesAll.length, profilesAtStart.length),
                averageOrderValue, previousAverageOrderValue, averageOrderValueChange: percentChange(averageOrderValue, previousAverageOrderValue),
                productsSold: productRows.reduce((sum, item) => sum + item.units, 0),
                successfulPayments, previousSuccessfulPayments: 0,
                pendingOrders: filteredOrdersCurrent.filter((order) => ['pending_payment', 'pending', 'processing'].includes(order.status) && order.payment_status !== 'refunded').length,
                conversionRate: eventCounts.page_view ? Math.round((eventCounts.purchase / eventCounts.page_view) * 1000) / 10 : null,
            },
            salesTrend: groupByDay(paidCurrent, start, end),
            ordersTrend: groupByDay(filteredOrdersCurrent, start, end),
            categoryRows,
            productRows,
            lowStock,
            outOfStock,
            inventory: { totalProducts: products.filter((product) => product.is_active !== false).length, availableUnits: inventoryByProduct.reduce((sum, item) => sum + item.stock, 0), lowStockCount: lowStock.length, outOfStockCount: outOfStock.length, distribution: inventoryStockRows },
            customers: { totalRegistered: profilesAll.length, previousRegistered: profilesAtStart.length, newCustomers: profilesCurrent.length, returningCustomers: repeatCustomers, repeatPurchaseRate: paidCurrent.length ? Math.round((repeatCustomers / new Set(paidCurrent.filter((order) => order.user_id).map((order) => order.user_id)).size) * 1000) / 10 : 0, averageCustomerSpending: profilesAll.length ? Math.round(revenue / profilesAll.length) : 0, growth: profilesCurrent.map((profile) => ({ date: profile.created_at.slice(0, 10) })).reduce((rows, item) => { const found = rows.find((row) => row.date === item.date); if (found) found.customers += 1; else rows.push({ date: item.date, customers: 1 }); return rows; }, []).sort((a, b) => a.date.localeCompare(b.date)), highestSpending: spendRows },
            payments: { successful: successfulPayments, pending: pendingPayments, failed: failedPayments, successRate: filteredPayments.length ? Math.round((successfulPayments / filteredPayments.length) * 100) : 0, distribution: paymentDistribution, methods: [...paymentMethodMap.values()], unreconciled: filteredPayments.filter((payment) => ['awaiting_manual_verification', 'no_response', 'pending'].includes(payment.status)).length, mpesaTransactions: filteredPayments.filter((payment) => (payment.payment_method || payment.provider) === 'mpesa').length, revenue: successfulPaymentRevenue },
            traffic: { available: eventCounts.page_view > 0, uniqueSessions, events: eventCounts, funnel },
        });
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Unable to load analytics.' }, { status: 500 });
    }
}
