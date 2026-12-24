import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/services/customer-admin.service';
import { cleanText } from '@/lib/services/support.service';
import { FAQ_CATEGORIES } from '@/lib/support/constants';

const categoryValues = new Set(FAQ_CATEGORIES.map(({ value }) => value));

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { data, error } = await auth.admin.from('support_faq_entries').select('*').order('category').order('sort_order');
    if (error) return NextResponse.json({ error: 'Unable to load help articles.' }, { status: 500 });
    return NextResponse.json({ faqs: data || [] });
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    let payload;
    try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Submit valid help article data.' }, { status: 400 }); }
    const faq = validateFaq(payload);
    if (faq.error) return NextResponse.json({ error: faq.error }, { status: 400 });
    const { data, error } = await auth.admin.from('support_faq_entries').insert(faq.value).select('*').single();
    if (error) return NextResponse.json({ error: error.code === '23505' ? 'This question already exists in that category.' : 'Unable to create the help article.' }, { status: error.code === '23505' ? 409 : 500 });
    return NextResponse.json({ faq: data }, { status: 201 });
}

export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    let payload;
    try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Submit valid help article data.' }, { status: 400 }); }
    const id = cleanText(payload.id, 64);
    if (!id) return NextResponse.json({ error: 'An article ID is required.' }, { status: 400 });
    const faq = validateFaq(payload);
    if (faq.error) return NextResponse.json({ error: faq.error }, { status: 400 });
    const { data, error } = await auth.admin.from('support_faq_entries').update({ ...faq.value, updated_at: new Date().toISOString() }).eq('id', id).select('*').maybeSingle();
    if (error) return NextResponse.json({ error: error.code === '23505' ? 'This question already exists in that category.' : 'Unable to update the help article.' }, { status: error.code === '23505' ? 409 : 500 });
    if (!data) return NextResponse.json({ error: 'Help article not found.' }, { status: 404 });
    return NextResponse.json({ faq: data });
}

export async function DELETE(request) {
    const auth = await requireAdmin();
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    let payload;
    try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Submit a valid help article ID.' }, { status: 400 }); }
    const id = cleanText(payload.id, 64);
    if (!id) return NextResponse.json({ error: 'An article ID is required.' }, { status: 400 });
    const { error, count } = await auth.admin.from('support_faq_entries').delete({ count: 'exact' }).eq('id', id);
    if (error) return NextResponse.json({ error: 'Unable to delete the help article.' }, { status: 500 });
    if (!count) return NextResponse.json({ error: 'Help article not found.' }, { status: 404 });
    return NextResponse.json({ success: true });
}

function validateFaq(payload) {
    const category = cleanText(payload?.category, 40);
    const question = cleanText(payload?.question, 240);
    const answer = cleanText(payload?.answer, 5000);
    const sortOrder = Number(payload?.sort_order ?? 0);
    const relatedQuestions = payload?.related_questions ?? [];
    if (!categoryValues.has(category)) return { error: 'Choose a valid help category.' };
    if (question.length < 5) return { error: 'Enter a question with at least 5 characters.' };
    if (!answer) return { error: 'Add an answer or guidance for the customer.' };
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return { error: 'Sort order must be a whole number between 0 and 10,000.' };
    if (typeof payload?.is_active !== 'boolean') return { error: 'Choose whether this article is visible to customers.' };
    if (!Array.isArray(relatedQuestions) || relatedQuestions.length > 10 || relatedQuestions.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id)))) return { error: 'Choose up to 10 valid related questions.' };
    return { value: { category, question, answer, sort_order: sortOrder, is_active: payload.is_active, related_questions: [...new Set(relatedQuestions)] } };
}
