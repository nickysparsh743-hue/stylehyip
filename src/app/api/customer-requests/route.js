import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { normalizeEmail, validateEmail } from '@/lib/services/customer-admin.service';
import { findAuthUserByEmail } from '@/lib/services/auth-invitation.service';
import { notifyAllAdministrators } from '@/lib/services/notification.service';

export async function POST(request) {
    let payload;
    try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }

    const fullName = String(payload.fullName || '').trim();
    const email = normalizeEmail(payload.email);
    const phone = String(payload.phone || '').trim();
    const message = String(payload.message || '').trim();

    if (fullName.length < 2 || fullName.length > 120 || !validateEmail(email) || email.length > 254 || phone.length > 40 || message.length > 1000) {
        return NextResponse.json({ error: 'Enter a valid name, email, phone number, and message.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    let existingAuth;
    let pending;
    try {
        [existingAuth, { data: pending }] = await Promise.all([
            findAuthUserByEmail(admin, email),
            admin.from('customer_requests').select('id').eq('email', email).eq('status', 'pending').maybeSingle(),
        ]);
    } catch {
        return NextResponse.json({ error: 'Unable to submit your request right now. Please try again later.' }, { status: 503 });
    }

    // Keep duplicate and existing-account submissions indistinguishable to reduce email enumeration.
    if (existingAuth || pending) return NextResponse.json({ success: true });

    const { data, error } = await admin
        .from('customer_requests')
        .insert({ full_name: fullName, email, phone, message, status: 'pending' })
        .select('*')
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Notify administrators about the new account request
    try {
        await notifyAllAdministrators({ title: 'New customer request', body: `${fullName} submitted an account request.`, type: 'customer_request', referenceId: data.id, referenceType: 'customer_request', eventKey: `customer_request:${data.id}` }).catch((notificationError) => console.error(notificationError));
    } catch (notificationError) {
        console.error('Error notifying administrators:', notificationError);
        // Handle notification error (e.g., log it, send a response, etc.)
    }

    return NextResponse.json({ success: true, request: data });
}
