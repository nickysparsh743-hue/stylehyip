import { createSupabaseServerClient } from '../supabase/server';

export async function getCategories({ limit = null, includeInactive = false } = {}) {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from('categories').select('*').order('created_at', { ascending: false });
  if (!includeInactive) query = query.eq('is_active', true);

  if (limit !== null && limit !== undefined && Number(limit) > 0) {
    query = query.limit(Number(limit));
  }

  const { data, error } = await query;

  if (error) throw error;

  return data || [];
}

export async function getCategoryBySlug(slug) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('categories').select('*').eq('slug', slug).eq('is_active', true).maybeSingle();

  if (error) throw error;

  return data || null;
}

const categoryFields = new Set(['name', 'slug', 'description', 'background_image_url', 'seo_title', 'meta_description', 'focus_keyword', 'og_image_url', 'is_active']);

function sanitizeCategoryPayload(payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Category data must be an object.');
  const updates = Object.fromEntries(Object.entries(payload)
    .filter(([key]) => categoryFields.has(key))
    .map(([key, value]) => [key, typeof value === 'string' ? value.trim().slice(0, key === 'description' ? 10000 : key === 'meta_description' ? 320 : 500) || null : value]));
  if (updates.slug) updates.slug = updates.slug.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 180);
  if (Object.hasOwn(payload, 'name') && !updates.name) throw new Error('Category name is required.');
  if (Object.hasOwn(payload, 'slug') && !updates.slug) throw new Error('Category SEO slug must contain letters or numbers.');
  for (const key of ['background_image_url', 'og_image_url']) {
    if (!updates[key]) continue;
    try {
      const url = new URL(updates[key]);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
    } catch {
      throw new Error(`${key} must be a valid HTTP or HTTPS URL.`);
    }
  }
  return updates;
}

export async function createCategory(payload = {}) {
  const supabase = await createSupabaseServerClient();
  const values = sanitizeCategoryPayload(payload);
  if (!values.name || !values.slug) throw new Error('Category name and slug are required.');
  const { data, error } = await supabase.from('categories').insert(values).select('*').single();

  if (error) {
    throw error;
  }

  return data;
}

export async function updateCategory(id, payload = {}) {
  const supabase = await createSupabaseServerClient();
  const updates = sanitizeCategoryPayload(payload);
  const { data, error } = await supabase.from('categories').update(updates).eq('id', id).select('*').single();

  if (error) {
    throw error;
  }

  return data;
}

export async function deleteCategory(id) {
  const supabase = await createSupabaseServerClient();
  const { data: linkedProducts, error: lookupError } = await supabase.from('products').select('id').eq('category_id', id).limit(1);

  if (lookupError) {
    throw lookupError;
  }

  if ((linkedProducts || []).length > 0) {
    const error = new Error('This category still has products assigned. Move or remove them first.');
    error.code = 'CATEGORY_HAS_PRODUCTS';
    throw error;
  }

  const { error } = await supabase.from('categories').delete().eq('id', id);

  if (error) {
    throw error;
  }

  return true;
}
