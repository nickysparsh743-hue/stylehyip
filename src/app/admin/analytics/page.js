'use client';

import { useCallback, useEffect, useState } from 'react';
import {
    BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { RefreshCw, Download, TrendingUp, ShoppingBag, Users, CreditCard, Package, Activity, FileText } from 'lucide-react';

const COLORS = ['#C8A24C', '#000000', '#FFD700', '#78716c', '#10b981', '#ef4444'];

function formatKes(value) {
    return `KES ${Number(value || 0).toLocaleString('en-KE')}`;
}

function changeLabel(value) {
    if (value === null || value === undefined) return 'No prior-period data';
    return `${value >= 0 ? '+' : ''}${value}% vs previous period`;
}

function StatCard({ title, value, change, icon: Icon }) {
    return <div className="rounded-[1.25rem] border border-stone-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{title}</p><p className="mt-2 text-2xl font-semibold text-stone-950">{value}</p><p className="mt-2 text-xs text-stone-500">{change}</p></div><div className="rounded-xl bg-[#FFF8DC] p-2 text-[#9A7A2F]"><Icon size={18} /></div></div></div>;
}

function ChartCard({ title, children, action }) {
    return <section className="min-w-0 rounded-[1.5rem] border border-stone-200 bg-white p-4 shadow-sm sm:p-6"><div className="mb-5 flex items-center justify-between gap-3"><h2 className="font-semibold text-stone-900">{title}</h2>{action}</div>{children}</section>;
}

function exportRows(rows, filename, type = 'csv') {
    if (!rows?.length) return;
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => `"${String(row[header] ?? '').replaceAll('"', '""')}"`).join(','))].join('\n');
    const blob = type === 'xls'
        ? new Blob([`<html><head><meta charset="UTF-8"></head><body><table><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((row) => `<tr>${headers.map((h) => `<td>${String(row[h] ?? '').replaceAll('&', '&amp;')}</td>`).join('')}</tr>`).join('')}</table></body></html>`], { type: 'application/vnd.ms-excel' })
        : new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}.${type}`;
    link.click();
    URL.revokeObjectURL(url);
}

export default function AnalyticsPage() {
    const [preset, setPreset] = useState('30');
    const [customStart, setCustomStart] = useState('');
    const [customEnd, setCustomEnd] = useState('');
    const [category, setCategory] = useState('');
    const [product, setProduct] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('');
    const [status, setStatus] = useState('');
    const [tab, setTab] = useState('sales');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [data, setData] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams();
            if (preset === 'custom') {
                if (!customStart || !customEnd) throw new Error('Choose both a start and end date.');
                params.set('start', customStart);
                params.set('end', `${customEnd}T23:59:59.999Z`);
            } else {
                if (/^(yesterday|month|last-month|year)$/.test(preset)) params.set('preset', preset);
                else params.set('days', preset);
            }
            if (category) params.set('category', category);
            if (product) params.set('product', product);
            if (paymentMethod) params.set('paymentMethod', paymentMethod);
            if (status) params.set('status', status);
            const response = await fetch(`/api/admin/analytics?${params}`, { cache: 'no-store' });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || 'Unable to load analytics.');
            setData(payload);
        } catch (loadError) { setError(loadError.message); }
        finally { setLoading(false); }
    }, [preset, customStart, customEnd, category, product, paymentMethod, status]);

    useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

    const summary = data?.summary;
    const exportReport = (type) => {
        let rows = [];
        let filename = 'analytics-sales';
        if (tab === 'sales') rows = data?.salesTrend?.map((row) => ({ date: row.date, revenue: row.revenue, orders: row.orders })) || [];
        if (tab === 'products') rows = data?.productRows || [];
        if (tab === 'customers') rows = data?.customers?.highestSpending || [];
        if (tab === 'payments') rows = data?.payments?.distribution || [];
        if (tab === 'inventory') rows = data?.lowStock?.concat(data?.outOfStock || []).map((row) => ({ product: row.name, category: row.category, stock: row.stock, threshold: row.threshold })) || [];
        exportRows(rows, filename, type);
    };

    const tabs = [['sales', 'Sales'], ['products', 'Products'], ['customers', 'Customers'], ['payments', 'Payments'], ['inventory', 'Inventory'], ['traffic', 'Traffic']];

    return <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Admin · Intelligence</p><h1 className="mt-2 text-3xl font-semibold text-stone-950">Analytics & Reports</h1></div><div className="flex gap-2"><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold"><RefreshCw size={15} />Refresh</button><button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-stone-950 px-4 py-2 text-sm font-semibold text-white"><FileText size={15} />PDF</button></div></div>

        <div className="mt-6 grid gap-3 rounded-[1.5rem] border border-stone-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-6">
            <label className="text-xs font-semibold text-stone-600">Period<select value={preset} onChange={(event) => setPreset(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-900"><option value="1">Today</option><option value="yesterday">Yesterday</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="month">This month</option><option value="last-month">Last month</option><option value="year">This year</option><option value="custom">Custom range</option></select></label>
            {preset === 'custom' ? <><label className="text-xs font-semibold text-stone-600">Start<input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm" /></label><label className="text-xs font-semibold text-stone-600">End<input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm" /></label></> : null}
            <label className="text-xs font-semibold text-stone-600">Payment method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"><option value="">All methods</option><option value="mpesa">M-Pesa</option></select></label>
            <label className="text-xs font-semibold text-stone-600">Order status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"><option value="">All statuses</option><option value="pending_payment">Pending payment</option><option value="pending">Pending</option><option value="processing">Processing</option><option value="paid">Paid</option><option value="shipped">Shipped</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option></select></label>
            <label className="text-xs font-semibold text-stone-600">Category<select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"><option value="">All categories</option>{(data?.categoryRows || []).map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}</select></label>
            <label className="text-xs font-semibold text-stone-600">Product<select value={product} onChange={(event) => setProduct(event.target.value)} className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"><option value="">All products</option>{(data?.productRows || []).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        </div>

        <nav className="mt-6 flex gap-2 overflow-x-auto" aria-label="Analytics sections">{tabs.map(([key, label]) => <button type="button" key={key} onClick={() => setTab(key)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === key ? 'bg-stone-950 text-white' : 'border border-stone-300 bg-white text-stone-700'}`}>{label}</button>)}</nav>

        {loading ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4, 5, 6, 7, 8].map((item) => <div key={item} className="h-32 animate-pulse rounded-[1.25rem] bg-stone-200" />)}</div> : error ? <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">{error}</div> : data ? <>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[
                ['Total Revenue', formatKes(summary.revenue), changeLabel(summary.revenueChange), TrendingUp],
                ['Total Orders', summary.orders, changeLabel(summary.ordersChange), ShoppingBag],
                ['Total Customers', summary.customers, changeLabel(summary.customersChange), Users],
                ['Average Order Value', formatKes(summary.averageOrderValue), changeLabel(summary.averageOrderValueChange), Activity],
                ['Products Sold', summary.productsSold, 'Units from paid orders', Package],
                ['Successful Payments', summary.successfulPayments, 'Paid or successful payment records', CreditCard],
                ['Pending Orders', summary.pendingOrders, 'Awaiting fulfilment or payment', ShoppingBag],
                ['Conversion Rate', summary.conversionRate === null ? 'Unavailable' : `${summary.conversionRate}%`, summary.conversionRate === null ? 'Visitor/purchase event tracking unavailable' : 'Purchase events ÷ page views', TrendingUp],
            ].map(([title, value, change, icon]) => <StatCard key={title} title={title} value={value} change={change} icon={icon} />)}</div>

            {tab === 'sales' ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><ChartCard title="Revenue trend" action={<ExportMenu onExport={exportReport} />}><div className="h-72"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.salesTrend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis tickFormatter={(value) => `KES ${value}`} /><Tooltip formatter={(value) => formatKes(value)} /><Area type="monotone" dataKey="revenue" stroke="#C8A24C" fill="#F0D98A" /></AreaChart></ResponsiveContainer></div></ChartCard><ChartCard title="Orders over time"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.ordersTrend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="orders" fill="#000000" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></ChartCard><ChartCard title="Sales by category"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categoryRows} dataKey="revenue" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={2}>{data.categoryRows.map((row, index) => <Cell key={row.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={(value) => formatKes(value)} /><Legend /></PieChart></ResponsiveContainer></div></ChartCard><ChartCard title="Revenue by category"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.categoryRows} layout="vertical"><XAxis type="number" tickFormatter={(value) => `KES ${value}`} /><YAxis type="category" dataKey="name" width={100} /><Tooltip formatter={(value) => formatKes(value)} /><Bar dataKey="revenue" fill="#C8A24C" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div></ChartCard></div> : null}

            {tab === 'products' ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><ChartCard title="Top-selling products"><div className="h-80"><ResponsiveContainer width="100%" height="100%"><BarChart data={[...data.productRows].sort((a, b) => b.units - a.units).slice(0, 10)} layout="vertical"><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={120} /><Tooltip /><Bar dataKey="units" fill="#C8A24C" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div></ChartCard><ChartCard title="Revenue by product"><div className="h-80"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.productRows.slice(0, 10)} layout="vertical"><XAxis type="number" tickFormatter={(value) => `KES ${value}`} /><YAxis type="category" dataKey="name" width={120} /><Tooltip formatter={(value) => formatKes(value)} /><Bar dataKey="revenue" fill="#000000" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div></ChartCard><ChartCard title="Low-stock products"><Table rows={data.lowStock.map((row) => [row.name, row.category, row.stock, row.threshold])} headers={['Product', 'Category', 'Stock', 'Threshold']} /></ChartCard><ChartCard title="Out-of-stock products"><Table rows={data.outOfStock.map((row) => [row.name, row.category, row.stock, row.threshold])} headers={['Product', 'Category', 'Stock', 'Threshold']} empty="No out-of-stock products." /></ChartCard></div> : null}

            {tab === 'customers' ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><ChartCard title="Customer registration trend"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.customers.growth}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis allowDecimals={false} /><Tooltip /><Line type="monotone" dataKey="customers" stroke="#C8A24C" strokeWidth={3} /></LineChart></ResponsiveContainer></div></ChartCard><ChartCard title="Customer spending summary"><div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-stone-50 p-4"><p className="text-xs text-stone-500">Repeat purchase rate</p><p className="mt-2 text-xl font-semibold">{data.customers.repeatPurchaseRate}%</p></div><div className="rounded-xl bg-stone-50 p-4"><p className="text-xs text-stone-500">Average spending</p><p className="mt-2 text-xl font-semibold">{formatKes(data.customers.averageCustomerSpending)}</p></div><div className="rounded-xl bg-stone-50 p-4"><p className="text-xs text-stone-500">New customers</p><p className="mt-2 text-xl font-semibold">{data.customers.newCustomers}</p></div><div className="rounded-xl bg-stone-50 p-4"><p className="text-xs text-stone-500">Returning customers</p><p className="mt-2 text-xl font-semibold">{data.customers.returningCustomers}</p></div></div></ChartCard><ChartCard title="Highest-spending customers"><Table rows={data.customers.highestSpending.map((row) => [row.name, row.orders, formatKes(row.spend)])} headers={['Customer', 'Paid orders', 'Spend']} empty="No paid customer orders in this period." /></ChartCard></div> : null}

            {tab === 'payments' ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><ChartCard title="Payment distribution"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.payments.distribution} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="82%">{data.payments.distribution.map((row, index) => <Cell key={row.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></div></ChartCard><ChartCard title="Payment overview"><div className="grid grid-cols-2 gap-3"><StatCard title="Success rate" value={`${data.payments.successRate}%`} change="Successful ÷ all payment records" icon={CreditCard} /><StatCard title="M-Pesa transactions" value={data.payments.mpesaTransactions} change="Payment attempts" icon={CreditCard} /><StatCard title="Unreconciled" value={data.payments.unreconciled} change="Needs reconciliation" icon={Activity} /><StatCard title="Revenue" value={formatKes(data.payments.revenue)} change="Successful payment records" icon={TrendingUp} /></div></ChartCard><ChartCard title="Revenue by payment method"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.payments.methods}><XAxis dataKey="name" /><YAxis tickFormatter={(value) => `KES ${value}`} /><Tooltip formatter={(value) => formatKes(value)} /><Bar dataKey="revenue" fill="#C8A24C" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></ChartCard></div> : null}

            {tab === 'inventory' ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><ChartCard title="Stock distribution by category"><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.inventory.distribution}><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="stock" fill="#000000" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></ChartCard><ChartCard title="Inventory overview"><div className="grid grid-cols-2 gap-3"><StatCard title="Total products" value={data.inventory.totalProducts} change="Active catalog" icon={Package} /><StatCard title="Available units" value={data.inventory.availableUnits} change="Across inventory records" icon={Package} /><StatCard title="Low stock" value={data.inventory.lowStockCount} change="At or below threshold" icon={Activity} /><StatCard title="Out of stock" value={data.inventory.outOfStockCount} change="Zero or negative stock" icon={Package} /></div></ChartCard></div> : null}

            {tab === 'traffic' ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><ChartCard title="Shopping conversion funnel">{data.traffic.available ? <div className="h-80"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.traffic.funnel} layout="vertical"><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={140} /><Tooltip /><Bar dataKey="value" fill="#C8A24C" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div> : <Empty message="No reliable visitor or purchase event data is available yet." />}</ChartCard><ChartCard title="Tracked events"><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{Object.entries(data.traffic.events).map(([name, value]) => <div key={name} className="rounded-xl bg-stone-50 p-4"><p className="text-xs text-stone-500">{name.replaceAll('_', ' ')}</p><p className="mt-2 text-xl font-semibold">{value}</p></div>)}</div><p className="mt-4 text-xs text-stone-500">Unique sessions: {data.traffic.uniqueSessions}</p></ChartCard></div> : null}
        </> : null}
    </main>;
}

function ExportMenu({ onExport }) {
    return <div className="flex gap-2"><button type="button" onClick={() => onExport('csv')} className="inline-flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold"><Download size={13} />CSV</button><button type="button" onClick={() => onExport('xls')} className="inline-flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold"><Download size={13} />Excel</button></div>;
}

function Table({ rows, headers, empty = 'No data available for this period.' }) {
    return rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-stone-500"><tr>{headers.map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t border-stone-100">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-3 text-stone-700">{cell}</td>)}</tr>)}</tbody></table></div> : <Empty message={empty} />;
}

function Empty({ message }) {
    return <div className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">{message}</div>;
}
