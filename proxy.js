import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';

export const config = {
    matcher: ['/admin/:path*', '/profile', '/profile/:path*', '/orders', '/orders/:path*', '/api/admin/:path*'],
};

export async function proxy(request) {
    const pathname = request.nextUrl.pathname;
    const response = NextResponse.next({ request: { headers: request.headers } });
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) => {
                        request.cookies.set(name, value);
                        response.cookies.set(name, value, options);
                    });
                },
            },
        }
    );

    const { data: { user }, error } = await supabase.auth.getUser();
    const isAdminRoute = pathname.startsWith('/admin') || pathname.startsWith('/api/admin');
    const isProtectedRoute = pathname === '/profile' || pathname.startsWith('/orders') || isAdminRoute;

    const respond = (destination, status = 307) => {
        const result = NextResponse.redirect(new URL(destination, request.url), status);
        response.cookies.getAll().forEach((cookie) => result.cookies.set(cookie));
        return result;
    };

    if (isProtectedRoute && (error || !user)) {
        if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const loginUrl = new URL('/auth/login', request.url);
        loginUrl.searchParams.set('next', pathname);
        return respond(`${loginUrl.pathname}${loginUrl.search}`);
    }

    if (isProtectedRoute && user) {
        const { data: profile } = await supabase.from('profiles')
            .select('role,account_status,account_status_until,is_active,deleted_at')
            .eq('id', user.id)
            .maybeSingle();
        const status = profile?.account_status;
        const expiredBlock = status === 'blocked' && profile?.account_status_until
            && new Date(profile.account_status_until).getTime() <= Date.now();
        const restricted = !profile || profile.deleted_at || profile.is_active === false
            || (!expiredBlock && ['blocked', 'banned', 'pending_verification'].includes(status));

        if (restricted) {
            if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Account access is restricted.' }, { status: 403 });
            return respond('/auth/login?restricted=1');
        }

        if (isAdminRoute && (profile.role || '').trim().toLowerCase() !== 'admin') {
            if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            return new NextResponse('Forbidden', { status: 403 });
        }
    }

    return response;
}
