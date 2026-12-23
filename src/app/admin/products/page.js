'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import ImageUploader from '@/components/ui/ImageUploader';
import { uploadProductImage, deleteStorageFile, getStorageFilePathFromUrl } from '@/lib/supabase/storage';

const emptyForm = {
    name: '',
    slug: '',
    description: '',
    price: '0',
    stock: '0',
    lowStockThreshold: '5',
    sku: '',
    category_id: '',
    image_url: '',
    seo_title: '',
    meta_description: '',
    focus_keyword: '',
    image_alt: '',
    canonical_url: '',
    og_image_url: '',
    is_featured: false,
};

export default function AdminProductsPage() {
    const { push } = useToast();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [editingProductId, setEditingProductId] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [busyProductId, setBusyProductId] = useState(null);
    const [isUploadingImage, setIsUploadingImage] = useState(false);
    const [imageError, setImageError] = useState(null);
    const [oldImagePath, setOldImagePath] = useState(null);
    const editFormRef = useRef(null);

    async function loadData() {
        const [productsResponse, categoriesResponse] = await Promise.all([
            fetch('/api/products'),
            fetch('/api/categories'),
        ]);

        if (productsResponse.ok) {
            setProducts(await productsResponse.json());
        }

        if (categoriesResponse.ok) {
            setCategories(await categoriesResponse.json());
        }
    }

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadData();
        }, 0);

        return () => {
            window.clearTimeout(timer);
        };
    }, []);

    function resetForm() {
        setEditingProductId(null);
        setForm(emptyForm);
        setOldImagePath(null);
        setImageError(null);
    }

    function startEdit(product) {
        setEditingProductId(product.id);
        setForm({
            name: product.name || '',
            slug: product.slug || '',
            description: product.description || '',
            price: String(product.price ?? 0),
            stock: String(product.stock ?? product.inventory?.stock ?? 0),
            lowStockThreshold: String(product.inventory?.low_stock_threshold ?? 5),
            sku: product.inventory?.sku || '',
            category_id: product.category_id || '',
            image_url: product.image_url || '',
            seo_title: product.seo_title || '',
            meta_description: product.meta_description || '',
            focus_keyword: product.focus_keyword || '',
            image_alt: product.image_alt || '',
            canonical_url: product.canonical_url || '',
            og_image_url: product.og_image_url || '',
            is_featured: Boolean(product.is_featured),
        });
        setOldImagePath(product.image_url ? getStorageFilePathFromUrl(product.image_url) : null);

        window.requestAnimationFrame(() => {
            editFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            editFormRef.current?.querySelector('input')?.focus({ preventScroll: true });
        });
    }

    async function handleImageUpload(file) {
        setImageError(null);
        setIsUploadingImage(true);

        try {
            const { publicUrl, path } = await uploadProductImage(file);

            if (oldImagePath) {
                try {
                    await deleteStorageFile(oldImagePath);
                } catch (deleteError) {
                    console.warn('Failed to delete old image:', deleteError);
                }
            }

            setForm((prev) => ({ ...prev, image_url: publicUrl }));
            setOldImagePath(path);
        } catch (error) {
            setImageError(error.message || 'Failed to upload image');
        } finally {
            setIsUploadingImage(false);
        }
    }

    async function onSubmit(event) {
        event.preventDefault();
        if (isSubmitting) {
            return;
        }

        setIsSubmitting(true);

        try {
            const payload = {
                ...form,
                price: Number(form.price),
                stock: Number(form.stock),
                lowStockThreshold: Number(form.lowStockThreshold),
                sku: form.sku,
                is_featured: Boolean(form.is_featured),
            };

            const response = await fetch('/api/products', {
                method: editingProductId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editingProductId ? { id: editingProductId, ...payload } : payload),
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.error || 'Unable to save product.');
            }

            push(editingProductId ? 'Product updated.' : 'Product saved.', 'success');
            await loadData();
            resetForm();
        } catch (error) {
            push(error.message || 'Unable to save product.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    }

    async function onDelete(product) {
        if (!window.confirm(`Delete ${product.name}?`)) {
            return;
        }

        setBusyProductId(product.id);

        try {
            const response = await fetch('/api/products', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: product.id }),
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.error || 'Unable to delete product.');
            }

            push('Product deleted.', 'success');
            await loadData();
            if (editingProductId === product.id) {
                resetForm();
            }
        } catch (error) {
            push(error.message || 'Unable to delete product.', 'error');
        } finally {
            setBusyProductId(null);
        }
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">Admin</p>
                    <h1 className="mt-2 text-3xl font-semibold text-stone-900">Products</h1>
                </div>
                <Link href="/admin/products/new" className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Add product</Link>
            </div>

            <div className="mt-8 rounded-[2rem] border border-stone-200 bg-white p-8 shadow-sm">
                <h2 className="text-xl font-semibold text-stone-900">{editingProductId ? 'Edit product' : 'Create product'}</h2>
                <form onSubmit={onSubmit} className="mt-6 grid gap-4 md:grid-cols-2" ref={editFormRef}>
                    <input
                        className="w-full rounded-2xl border border-stone-300 px-4 py-3"
                        placeholder="Product name"
                        value={form.name}
                        onChange={(event) => {
                            const name = event.target.value;
                            setForm((prev) => {
                                if (editingProductId) return { ...prev, name };
                                const slug = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
                                return { ...prev, name, slug };
                            });
                        }}
                        required
                    />
                    <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="SEO slug (generated from name)" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} />
                    <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="Price" type="number" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required />
                    <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="Stock" type="number" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} required />
                    <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="SKU (optional)" value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} />
                    <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="Low-stock threshold" type="number" min="0" value={form.lowStockThreshold} onChange={(event) => setForm({ ...form, lowStockThreshold: event.target.value })} required />
                    <div className="md:col-span-2">
                        <ImageUploader
                            label="Product image"
                            previewUrl={form.image_url}
                            onImageUpload={handleImageUpload}
                            isUploading={isUploadingImage}
                            error={imageError}
                        />
                        <div className="mt-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                            <label className="mb-2 block text-sm font-semibold text-stone-800">Or paste an image URL</label>
                            <input
                                value={form.image_url}
                                onChange={(event) => {
                                    setImageError(null);
                                    setForm({ ...form, image_url: event.target.value });
                                }}
                                className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3"
                                placeholder="https://example.com/image.jpg"
                            />
                            <p className="mt-2 text-xs text-stone-500">Upload a file or paste a direct image link from any website.</p>
                        </div>
                    </div>
                    <select value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })} className="w-full rounded-2xl border border-stone-300 px-4 py-3">
                        <option value="">Select Category</option>
                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>{category.name}</option>
                        ))}
                    </select>
                    <textarea className="min-h-[140px] w-full rounded-2xl border border-stone-300 px-4 py-3 md:col-span-2" placeholder="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                    <details className="rounded-2xl border border-stone-200 p-4 md:col-span-2">
                        <summary className="cursor-pointer font-semibold text-stone-800">Search and social preview settings</summary>
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                            <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="SEO title (defaults to product name)" maxLength={180} value={form.seo_title} onChange={(event) => setForm({ ...form, seo_title: event.target.value })} />
                            <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="Focus keyword" maxLength={200} value={form.focus_keyword} onChange={(event) => setForm({ ...form, focus_keyword: event.target.value })} />
                            <textarea className="min-h-[100px] w-full rounded-2xl border border-stone-300 px-4 py-3 md:col-span-2" placeholder="Meta description (defaults to product description)" maxLength={320} value={form.meta_description} onChange={(event) => setForm({ ...form, meta_description: event.target.value })} />
                            <input className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="Product image ALT text" maxLength={300} value={form.image_alt} onChange={(event) => setForm({ ...form, image_alt: event.target.value })} />
                            <input type="url" className="w-full rounded-2xl border border-stone-300 px-4 py-3" placeholder="Canonical URL (optional)" value={form.canonical_url} onChange={(event) => setForm({ ...form, canonical_url: event.target.value })} />
                            <input type="url" className="w-full rounded-2xl border border-stone-300 px-4 py-3 md:col-span-2" placeholder="Open Graph image URL (optional)" value={form.og_image_url} onChange={(event) => setForm({ ...form, og_image_url: event.target.value })} />
                        </div>
                    </details>
                    <label className="flex items-center gap-2 text-sm font-medium text-stone-700 md:col-span-2">
                        <input type="checkbox" checked={form.is_featured} onChange={(event) => setForm({ ...form, is_featured: event.target.checked })} />
                        Featured product
                    </label>
                    <div className="flex flex-wrap gap-3 md:col-span-2">
                        <button type="submit" disabled={isSubmitting} className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
                            {isSubmitting ? 'Saving…' : editingProductId ? 'Save changes' : 'Create product'}
                        </button>
                        {editingProductId ? (
                            <button type="button" onClick={resetForm} className="rounded-full border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700">
                                Cancel
                            </button>
                        ) : null}
                    </div>
                </form>
            </div>

            <div className="mt-8 grid gap-4">
                {products.map((product) => (
                    <div id={`product-${product.id}`} key={product.id} className="flex flex-col gap-4 rounded-[1.5rem] border border-stone-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
                        <div>
                            <h2 className="text-lg font-semibold text-stone-900">{product.name}</h2>
                            <p className="text-sm text-stone-600">{product.description}</p>
                            <p className="mt-2 text-sm font-semibold text-stone-900">{product.stock} in stock</p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            <button type="button" onClick={() => startEdit(product)} className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700">
                                Edit
                            </button>
                            <button type="button" onClick={() => onDelete(product)} disabled={busyProductId === product.id} className="rounded-full border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-60">
                                {busyProductId === product.id ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
