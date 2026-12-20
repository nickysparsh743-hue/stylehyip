import { NextResponse } from 'next/server';
import { createProduct, deleteProduct, getProducts, updateProduct } from '@/lib/services/product.service';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function requireAdmin() {
    const supabase = await createSupabaseServerClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
    }

    const { data: profile } = await supabase.from('profiles').select('role,is_active,account_status,deleted_at').eq('id', user.id).single();
    if (!profile?.role || profile.role?.trim()?.toLowerCase?.() !== 'admin' || profile.is_active === false || profile.account_status !== 'active' || profile.deleted_at) {
        return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
    }

    return { supabase };
}

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || '';
    const featured = searchParams.get('featured') === 'true';

    const admin = await requireAdmin();
    const products = await getProducts({ search, categorySlug: category, featured, includeInactive: !admin.error, includeInventory: !admin.error });
    return NextResponse.json(products);
}

export async function POST(request) {
    const admin = await requireAdmin();
    if (admin.error) {
        return admin.error;
    }

    try {
        const payload = await request.json();
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return NextResponse.json({ error: 'Product data must be an object.' }, { status: 400 });
        const product = await createProduct(payload);
        return NextResponse.json(product);
    } catch (error) {
        const status = error.message?.includes('must be') || error.message?.includes('required') || error.message?.includes('threshold') || error instanceof SyntaxError ? 400 : 500;
        return NextResponse.json({ error: error.message || 'Unable to save product.' }, { status });
    }
}

export async function PUT(request) {
    const admin = await requireAdmin();
    if (admin.error) {
        return admin.error;
    }

    try {
        const payload = await request.json();
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return NextResponse.json({ error: 'Product data must be an object.' }, { status: 400 });
        const { id, ...updates } = payload;
        if (!id) return NextResponse.json({ error: 'Product id is required.' }, { status: 400 });
        const product = await updateProduct(id, updates);
        return NextResponse.json(product);
    } catch (error) {
        const status = error.message?.includes('must be') || error.message?.includes('required') || error.message?.includes('threshold') || error instanceof SyntaxError ? 400 : 500;
        return NextResponse.json({ error: error.message || 'Unable to update product.' }, { status });
    }
}

export async function DELETE(request) {
    const admin = await requireAdmin();
    if (admin.error) {
        return admin.error;
    }

    const payload = await request.json().catch(() => ({}));
    const productId = payload.id || new URL(request.url).searchParams.get('id');

    if (!productId) {
        return NextResponse.json({ error: 'Product id is required.' }, { status: 400 });
    }

    try {
        await deleteProduct(productId);
        return NextResponse.json({ success: true });
    } catch (error) {
        if (error.code === '23503') {
            const detail = error.details || error.message || '';
            return NextResponse.json({
                error: detail.includes('inventory_movements')
                    ? 'This product has inventory history and cannot be deleted. Remove its inventory history first or archive the product.'
                    : 'This product is referenced by existing store data and cannot be deleted.',
            }, { status: 409 });
        }
        return NextResponse.json({ error: error.message || 'Unable to delete product.' }, { status: 500 });
    }
}
