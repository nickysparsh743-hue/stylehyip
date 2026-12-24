import { NextResponse } from 'next/server';
import { createCategory, deleteCategory, getCategories, updateCategory } from '@/lib/services/category.service';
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

export async function GET() {
    const admin = await requireAdmin();
    const categories = await getCategories({ includeInactive: !admin.error });
    return NextResponse.json(categories);
}

export async function POST(request) {
    const admin = await requireAdmin();
    if (admin.error) {
        return admin.error;
    }

    try {
        const payload = await request.json();
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return NextResponse.json({ error: 'Category data must be an object.' }, { status: 400 });
        const category = await createCategory(payload);
        return NextResponse.json(category);
    } catch (error) {
        const status = error.message?.includes('must be') || error.message?.includes('required') || error instanceof SyntaxError ? 400 : 500;
        return NextResponse.json({ error: error.message || 'Unable to save category.' }, { status });
    }
}

export async function PUT(request) {
    const admin = await requireAdmin();
    if (admin.error) {
        return admin.error;
    }

    try {
        const payload = await request.json();
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return NextResponse.json({ error: 'Category data must be an object.' }, { status: 400 });
        const { id, ...updates } = payload;
        if (!id) return NextResponse.json({ error: 'Category id is required.' }, { status: 400 });
        const category = await updateCategory(id, updates);
        return NextResponse.json(category);
    } catch (error) {
        const status = error.message?.includes('must be') || error.message?.includes('required') || error instanceof SyntaxError ? 400 : 500;
        return NextResponse.json({ error: error.message || 'Unable to update category.' }, { status });
    }
}

export async function DELETE(request) {
    const admin = await requireAdmin();
    if (admin.error) {
        return admin.error;
    }

    const payload = await request.json().catch(() => ({}));
    const categoryId = payload.id || new URL(request.url).searchParams.get('id');

    if (!categoryId) {
        return NextResponse.json({ error: 'Category id is required.' }, { status: 400 });
    }

    try {
        await deleteCategory(categoryId);
        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Unable to delete category.' }, { status: error.code === '23503' || error.code === 'CATEGORY_HAS_PRODUCTS' ? 409 : 500 });
    }
}
