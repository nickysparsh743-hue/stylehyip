import { createSupabaseServerClient } from '../supabase/server';

function mapProduct(product) {
  const categoryName = product.categories?.name || null;
  return {
    ...product,
    image: product.image_url || '/placeholder-product.svg',
    image_alt: product.image_alt || [product.name, categoryName].filter(Boolean).join(' — '),
    badge: product.is_featured ? 'Featured' : 'New',
    stock: product.stock ?? 0,
    inventory: Array.isArray(product.inventory) ? product.inventory[0] || null : product.inventory || null,
    category: product.categories?.slug || null,
    category_name: categoryName,
  };
}

async function findMatchingProductIds(supabase, search, includeInactive) {
  const terms = String(search || '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5)
    .map((term) => term.slice(0, 40));
  if (!terms.length) return [];

  const matches = await Promise.all(terms.map(async (term) => {
    const pattern = `%${term}%`;
    const productQueries = ['name', 'description', 'slug'].map((column) => {
      let query = supabase.from('products').select('id').ilike(column, pattern);
      if (!includeInactive) query = query.eq('is_active', true);
      return query;
    });
    let categoryQuery = supabase.from('categories').select('id').ilike('name', pattern);
    if (!includeInactive) categoryQuery = categoryQuery.eq('is_active', true);

    const results = await Promise.all([...productQueries, categoryQuery]);
    const errors = results.filter((result) => result.error);
    if (errors.length) throw errors[0].error;

    const productIds = results.slice(0, 3).flatMap((result) => (result.data || []).map((product) => product.id));
    const categoryIds = (results[3].data || []).map((category) => category.id);
    if (categoryIds.length) {
      let categoryProducts = supabase.from('products').select('id').in('category_id', categoryIds);
      if (!includeInactive) categoryProducts = categoryProducts.eq('is_active', true);
      const { data, error } = await categoryProducts;
      if (error) throw error;
      productIds.push(...(data || []).map((product) => product.id));
    }
    return productIds;
  }));

  return [...new Set(matches.flat())];
}

export function rankSearchResults(products, searchTerm) {
  const normalizedQuery = String(searchTerm || '').trim().toLowerCase();
  if (!normalizedQuery) {
    return products;
  }

  const queryWords = normalizedQuery.split(/\s+/).filter(Boolean);

  return [...products]
    .map((product) => {
      const name = String(product.name || '').toLowerCase();
      const description = String(product.description || '').toLowerCase();
      const categoryName = String(product.category_name || product.categories?.name || '').toLowerCase();
      const slug = String(product.slug || '').toLowerCase();

      let score = 0;

      if (name === normalizedQuery) score += 100;
      if (name.includes(normalizedQuery)) score += 80;
      if (slug.includes(normalizedQuery)) score += 70;
      if (categoryName.includes(normalizedQuery)) score += 60;

      for (const word of queryWords) {
        if (!word) continue;
        if (name.includes(word)) score += 25;
        if (description.includes(word)) score += 12;
        if (categoryName.includes(word)) score += 18;
        if (slug.includes(word)) score += 10;
      }

      return { product, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .map(({ product }) => product);
}

export async function getProducts({ search = '', categorySlug = '', categoryId = '', featured = false, limit = null, includeInactive = false, includeInventory = false } = {}) {
  const supabase = await createSupabaseServerClient();
  const inventorySelection = includeInventory ? ', inventory(sku,low_stock_threshold)' : '';
  const categorySelection = categorySlug ? 'categories!inner(name, slug)' : 'categories(name, slug)';
  let query = supabase
    .from('products')
    .select(`id, slug, name, description, price, stock, image_url, image_alt, seo_title, meta_description, focus_keyword, canonical_url, og_image_url, is_featured, is_active, created_at, category_id, ${categorySelection}${inventorySelection}`)
    .order('created_at', { ascending: false });

  if (!includeInactive) query = query.eq('is_active', true);

  if (featured) {
    query = query.eq('is_featured', true);
  }

  if (categoryId) {
    query = query.eq('category_id', categoryId);
  }

  if (categorySlug) {
    query = query.eq('categories.slug', categorySlug);
  }

  if (search) {
    const matchingIds = await findMatchingProductIds(supabase, search, includeInactive);
    if (!matchingIds.length) return [];
    query = query.in('id', matchingIds);
  }

  if (limit !== null && limit !== undefined && Number(limit) > 0) {
    query = query.limit(Number(limit));
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []).map(mapProduct);
}

export async function getProductBySlug(slug) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('products')
    .select('id, slug, name, description, price, stock, image_url, image_alt, seo_title, meta_description, focus_keyword, canonical_url, og_image_url, is_featured, is_active, created_at, category_id, categories(name, slug)')
    .eq('slug', slug)
    .eq('is_active', true)
    .single();

  if (error?.code === 'PGRST116') return null;
  if (error) throw error;

  const { data: reviews, error: reviewError } = await supabase
    .from('reviews')
    .select('rating')
    .eq('product_id', data.id)
    .eq('status', 'approved');
  const product = mapProduct(data);
  if (!reviewError && reviews?.length) {
    product.reviews = reviews.length;
    product.rating = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length;
  }
  return product;
}

const productFields = new Set([
  'name', 'slug', 'description', 'price', 'stock', 'category_id', 'image_url',
  'image_alt', 'seo_title', 'meta_description', 'focus_keyword', 'canonical_url',
  'og_image_url', 'is_featured', 'is_active',
]);

async function saveInventorySettings(supabase, productId, payload) {
  const updates = {};
  if (Object.hasOwn(payload, 'sku')) updates.sku = String(payload.sku || '').trim().slice(0, 100) || null;
  if (Object.hasOwn(payload, 'lowStockThreshold')) {
    const threshold = Number(payload.lowStockThreshold);
    if (!Number.isInteger(threshold) || threshold < 0) throw new Error('Low-stock threshold must be a non-negative whole number.');
    updates.low_stock_threshold = threshold;
  }
  if (!Object.keys(updates).length) return;

  const { data: inventory, error: lookupError } = await supabase.from('inventory').select('id').eq('product_id', productId).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  if (inventory) {
    const { error } = await supabase.from('inventory').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', inventory.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('inventory').insert({ product_id: productId, stock: Number(payload.stock || 0), ...updates });
    if (error) throw error;
  }
}

function sanitizeProductPayload(payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Product data must be an object.');
  const values = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!productFields.has(key)) continue;
    if (typeof value === 'string') {
      const maxLength = key === 'description' ? 10000 : key === 'meta_description' ? 320 : key === 'seo_title' ? 180 : 500;
      values[key] = value.trim().slice(0, maxLength) || null;
    } else {
      values[key] = value;
    }
  }
  if (values.name && !values.slug) {
    values.slug = values.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  if (values.slug) values.slug = values.slug.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 180);
  if (Object.hasOwn(payload, 'name') && !values.name) throw new Error('Product name is required.');
  if (Object.hasOwn(payload, 'slug') && !values.slug) throw new Error('Product SEO slug must contain letters or numbers.');
  if (values.price !== undefined) values.price = Math.max(0, Math.trunc(Number(values.price) || 0));
  if (values.stock !== undefined) values.stock = Math.max(0, Math.trunc(Number(values.stock) || 0));
  for (const key of ['canonical_url', 'og_image_url', 'image_url']) {
    if (values[key]) {
      try {
        const url = new URL(values[key]);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      } catch {
        throw new Error(`${key} must be a valid HTTP or HTTPS URL.`);
      }
    }
  }
  return values;
}

export async function createProduct(payload) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('products').insert(sanitizeProductPayload(payload)).select('*').single();

  if (error) {
    throw error;
  }

  await saveInventorySettings(supabase, data.id, payload);
  return data;
}

export async function updateProduct(id, payload) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('products').update(sanitizeProductPayload(payload)).eq('id', id).select('*').single();

  if (error) {
    throw error;
  }

  await saveInventorySettings(supabase, id, payload);
  return data;
}

export async function deleteProduct(id) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from('products').delete().eq('id', id);

  if (error) {
    throw error;
  }

  return true;
}
