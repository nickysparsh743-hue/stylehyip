import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DEFAULT_SITE_SETTINGS, getPublicSiteSettings, updateSiteSettingsSection } from '@/lib/services/site-settings.service';
import { sanitizeLegalContent } from '@/lib/security/sanitize-legal-content.mjs';

const urlFields = new Set(['websiteUrl', 'storeLogo', 'favicon', 'ogImage', 'canonicalUrl', 'heroBackgroundImage', 'promotionalBannerImage']);
const socialFields = new Set(['facebook', 'instagram', 'tiktok', 'twitter', 'youtube', 'whatsapp', 'linkedin']);

function validateSettings(section, values) {
    const defaults = DEFAULT_SITE_SETTINGS[section];
    if (!defaults || !values || typeof values !== 'object' || Array.isArray(values)) throw new Error('A valid settings section and object are required.');
    const cleaned = {};

    for (const [key, value] of Object.entries(values)) {
        if (!Object.hasOwn(defaults, key)) throw new Error(`Unknown setting: ${key}.`);
        const expected = defaults[key];

        if (section === 'about' && key === 'sections') {
            if (!Array.isArray(value)) throw new Error('About sections must be an array.');
            if (value.length > 12) throw new Error('About sections cannot exceed 12 entries.');
            cleaned.sections = value.map((sectionValue, index) => {
                if (!sectionValue || typeof sectionValue !== 'object') throw new Error(`About section ${index + 1} is invalid.`);
                const title = String(sectionValue.title || '').trim().slice(0, 180);
                const content = String(sectionValue.content || '').trim().slice(0, 10000);
                const image = String(sectionValue.image || '').trim().slice(0, 2000);
                const imageAlt = String(sectionValue.imageAlt || '').trim().slice(0, 180);
                if (!title && !content) throw new Error(`About section ${index + 1} requires a title or content.`);
                if (image) {
                    try { const url = new URL(image); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); }
                    catch { throw new Error(`About section ${index + 1} image must be a valid HTTP or HTTPS URL.`); }
                }
                return { title, content: sanitizeLegalContent(content), image, imageAlt, order: index };
            });
            continue;
        }

        if (typeof value !== typeof expected) throw new Error(`${key} has an invalid value type.`);
        if (typeof value === 'string') {
            const isLegal = section === 'legal';
            const maxLength = isLegal ? 100000 : (key.toLowerCase().includes('description') || key === 'description' ? 1000 : key.toLowerCase().includes('title') ? 180 : 2000);
            const text = value.trim();
            if (text.length > maxLength) throw new Error(`${key} exceeds the ${maxLength} character limit.`);
            if (urlFields.has(key) || (section === 'social' && socialFields.has(key)) || key === 'ogImage' || key === 'image') {
                if (text) {
                    try { const url = new URL(text); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); }
                    catch { throw new Error(`${key} must be a valid HTTP or HTTPS URL.`); }
                }
            }
            if (key === 'analyticsId' && text && !/^G-[A-Z0-9]{4,20}$/i.test(text)) throw new Error('Google Analytics ID must use the G-XXXXXXXXXX format.');
            if (key === 'twitterCard' && !['summary', 'summary_large_image'].includes(text)) throw new Error('Twitter card type is not supported.');
            cleaned[key] = isLegal ? sanitizeLegalContent(text) : text;
        } else {
            cleaned[key] = value;
        }
    }
    return cleaned;
}

export async function GET() {
    try {
        const settings = await getPublicSiteSettings();
        return NextResponse.json({ settings });
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Unable to load settings.' }, { status: 500 });
    }
}

export async function PUT(request) {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
        .from('profiles')
        .select('role,is_active,account_status,deleted_at')
        .eq('id', user.id)
        .maybeSingle();

    if (profile?.role?.trim()?.toLowerCase() !== 'admin' || profile.is_active === false || profile.account_status !== 'active' || profile.deleted_at) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    try {
        const payload = await request.json();
        const values = validateSettings(payload?.section, payload?.values);
        const settings = await updateSiteSettingsSection(payload.section, values);
        return NextResponse.json({ settings });
    } catch (error) {
        const status = error instanceof SyntaxError || error.message?.startsWith('Invalid settings') || error.message?.startsWith('Unknown setting') || error.message?.includes('valid') || error.message?.includes('limit') || error.message?.includes('format') || error.message?.includes('supported') || error.message?.includes('required') ? 400 : 500;
        return NextResponse.json({ error: error.message || 'Unable to save settings.' }, { status });
    }
}
