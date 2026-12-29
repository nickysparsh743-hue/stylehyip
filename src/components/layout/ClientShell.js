'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CartProvider, useCart } from '@/context/CartContext';
import { AuthProvider, useAuth } from '@/lib/context/AuthContext';
import { ToastProvider } from '@/components/ui/ToastProvider';
import NotificationCenter from '@/components/notifications/NotificationCenter';
import { siteConfig } from '@/lib/store-data';
import { trackAnalyticsEvent } from '@/lib/analytics';
import { FaFacebookF, FaInstagram, FaTiktok, FaXTwitter, FaYoutube, FaWhatsapp, FaLinkedinIn } from 'react-icons/fa6';
import { LogIn, LogOut, Menu, Package, Search, ShoppingBag, User, X } from 'lucide-react';

function NavBar({ siteSettings }) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();
    const { itemCount } = useCart();
    const { user, role, loading: authLoading, signOut } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const headerRef = useRef(null);

    const links = [
        { href: '/', label: 'Home' },
        { href: '/products', label: 'Products' },
        { href: '/categories', label: 'Categories' },
        { href: '/about', label: 'About Us' },
        { href: '/contact', label: 'Contact' },
    ];
    const isAdmin = !authLoading && role?.trim()?.toLowerCase() === 'admin';
    const visibleLinks = isAdmin ? [...links, { href: '/admin', label: 'Admin' }] : links;

    useEffect(() => {
        trackAnalyticsEvent('page_view', { pagePath: pathname });
        const closeTimer = window.setTimeout(() => {
            setMenuOpen(false);
            setSearchOpen(false);
        }, 0);
        return () => window.clearTimeout(closeTimer);
    }, [pathname]);

    useEffect(() => {
        function onPointerDown(event) {
            if (menuOpen && headerRef.current && !headerRef.current.contains(event.target)) setMenuOpen(false);
        }
        function onKeyDown(event) {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                setSearchOpen(false);
            }
        }
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('touchstart', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('touchstart', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [menuOpen]);

    function submitSearch(event) {
        event.preventDefault();
        const query = searchQuery.trim();
        setSearchOpen(false);
        router.push(query ? `/search?q=${encodeURIComponent(query)}` : '/products');
    }

    async function handleSignOut() {
        setMenuOpen(false);
        await signOut();
        router.replace('/');
    }

    const unauthorized = searchParams.get('unauthorized') === '1';
    const contact = siteSettings?.contact || {};
    const social = siteSettings?.social || {};
    const storeName = siteSettings?.general?.storeName || 'BanjLuxe';
    const configuredWhatsApp = String(social.whatsapp || '').trim();
    const whatsappDigits = String(contact.whatsappNumber || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');
    const normalizedWhatsApp = whatsappDigits.startsWith('0') ? `254${whatsappDigits.slice(1)}` : whatsappDigits;
    let whatsappHref = '';

    if (configuredWhatsApp) {
        try {
            const url = new URL(configuredWhatsApp);
            if (url.hostname.includes('wa.me') || url.hostname.includes('whatsapp.com')) {
                url.searchParams.set('text', `Hello ${storeName}, I would like help with my order or a product.`);
            }
            whatsappHref = url.toString();
        } catch {
            if (/^wa\.me\/|^whatsapp\.com\//i.test(configuredWhatsApp)) whatsappHref = `https://${configuredWhatsApp}`;
        }
    } else if (normalizedWhatsApp) {
        whatsappHref = `https://wa.me/${normalizedWhatsApp}?text=${encodeURIComponent(`Hello ${storeName}, I would like help with my order or a product.`)}`;
    }

    const isStorefrontPage = !/^\/(admin|auth|checkout)(\/|$)/.test(pathname);

    return (
        <>
            {unauthorized ? <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">You are not authorized to view the admin area.</div> : null}
            <div className="hidden border-b border-stone-200 bg-stone-950 px-4 py-2 text-sm text-stone-300 sm:block">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3"><span>🚚 Delivering across Kenya</span><span>💳 Pay securely with M-Pesa</span><span>📦 1-3 days nationwide delivery</span></div>
            </div>
            <header ref={headerRef} className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur">
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 md:py-4 lg:px-8">
                    <Link href="/" className="text-lg font-semibold tracking-[0.16em] uppercase text-stone-900 sm:text-xl">Style<span className="text-amber-500">Kicks</span></Link>

                    <nav className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex" aria-label="Primary navigation">
                        {visibleLinks.map((link) => {
                            const active = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
                            return <Link key={link.href} href={link.href} className={active ? 'text-stone-900' : 'hover:text-stone-900'}>{link.label}</Link>;
                        })}
                    </nav>

                    <div className="hidden items-center gap-3 md:flex">
                        <form onSubmit={submitSearch} className="flex items-center gap-2 rounded-full border border-stone-300 bg-stone-50 px-3 py-2">
                            <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search products" aria-label="Search products" className="w-32 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-400" />
                            <button type="submit" className="text-sm font-semibold text-stone-700">Search</button>
                        </form>
                        {authLoading ? <span aria-label="Loading account" aria-busy="true" className="h-9 w-20 animate-pulse rounded-full border border-stone-200 bg-stone-100" /> : user ? <><NotificationCenter /><Link href="/profile" className="rounded-full border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700">Profile</Link><button type="button" onClick={handleSignOut} className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-black">Sign out</button></> : <Link href="/auth/login" className="rounded-full border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700">Login</Link>}
                        <Link href="/cart" className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white">Bag ({itemCount})</Link>
                    </div>

                    <div className="flex items-center gap-0 md:hidden">
                        <button type="button" aria-label="Search products" aria-expanded={searchOpen} onClick={() => { setSearchOpen((value) => !value); setMenuOpen(false); }} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-800 hover:bg-stone-100"><Search className="h-5 w-5" aria-hidden="true" /></button>
                        <Link href="/cart" aria-label={`Shopping bag with ${itemCount} items`} className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-800 hover:bg-stone-100"><ShoppingBag className="h-5 w-5" aria-hidden="true" />{itemCount > 0 ? <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold text-black">{itemCount > 99 ? '99+' : itemCount}</span> : null}</Link>
                        {!authLoading && user ? <NotificationCenter /> : !authLoading ? <Link href="/auth/login" aria-label="Login" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-800 hover:bg-stone-100"><LogIn className="h-5 w-5" aria-hidden="true" /></Link> : null}
                        <button type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="mobile-navigation-menu" onClick={() => { setMenuOpen((value) => !value); setSearchOpen(false); }} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-900 hover:bg-stone-100">{menuOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}</button>
                    </div>
                </div>

                {searchOpen ? <div className="absolute left-0 right-0 border-t border-stone-200 bg-white px-4 py-3 shadow-lg md:hidden"><form onSubmit={submitSearch} className="mx-auto flex max-w-7xl items-center gap-2 rounded-full border border-stone-300 bg-stone-50 px-4 py-2"><Search className="h-5 w-5 shrink-0 text-stone-500" aria-hidden="true" /><input autoFocus type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search products" aria-label="Search products" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-stone-800 outline-none" /><button type="submit" className="min-h-11 rounded-full bg-stone-900 px-4 text-sm font-semibold text-white">Search</button></form></div> : null}

                {menuOpen ? <div id="mobile-navigation-menu" className="absolute left-0 right-0 top-full border-b border-stone-200 bg-white px-4 pb-5 pt-3 shadow-xl md:hidden"><nav aria-label="Mobile navigation" className="mx-auto max-w-7xl"><p className="px-3 py-2 text-xs font-bold uppercase tracking-[0.18em] text-stone-400">Explore</p><div className="grid grid-cols-2 gap-1"><Link href="/" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">Home</Link><Link href="/products" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">Shop</Link><Link href="/categories" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">Categories</Link><Link href="/about" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">About Us</Link><Link href="/contact" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">Contact Us</Link><Link href="/contact#help-center" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">Help Center</Link></div><div className="mt-3 border-t border-stone-200 pt-3"><p className="px-3 py-2 text-xs font-bold uppercase tracking-[0.18em] text-stone-400">Account</p>{authLoading ? null : user ? <div className="grid grid-cols-2 gap-2"><Link href="/profile" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-800"><User className="h-4 w-4" aria-hidden="true" />My Profile</Link><Link href="/orders" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-800"><Package className="h-4 w-4" aria-hidden="true" />My Orders</Link>{isAdmin ? <Link href="/admin" onClick={() => setMenuOpen(false)} className="col-span-2 flex min-h-12 items-center rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-800">Admin Dashboard</Link> : null}<button type="button" onClick={handleSignOut} className="col-span-2 flex min-h-12 items-center gap-2 rounded-xl bg-stone-900 px-3 text-sm font-semibold text-white"><LogOut className="h-4 w-4" aria-hidden="true" />Sign Out</button></div> : <div className="grid grid-cols-2 gap-2"><Link href="/auth/login" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center justify-center rounded-xl bg-stone-900 px-3 text-sm font-semibold text-white">Login</Link><Link href="/auth/signup" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center justify-center rounded-xl border border-stone-300 px-3 text-sm font-semibold text-stone-800">Sign Up</Link></div>}</div></nav></div> : null}
            </header>

            {whatsappHref && isStorefrontPage ? <a href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label={`Chat with ${storeName} support on WhatsApp`} title="Chat on WhatsApp" className="fixed bottom-24 right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_8px_24px_rgba(37,211,102,0.38)] transition hover:-translate-y-0.5 hover:bg-[#20bd5a] sm:bottom-6 sm:h-16 sm:w-16"><FaWhatsapp className="h-7 w-7" aria-hidden="true" /></a> : null}
        </>
    );
}

function Footer({ siteSettings }) {
    const general = siteSettings?.general || {};
    const contact = siteSettings?.contact || {};
    const social = siteSettings?.social || {};
    const legal = siteSettings?.legal || {};
    const supportEmail = contact.supportEmail || contact.businessEmail;
    const whatsapp = String(social.whatsapp || '').trim() || (String(contact.whatsappNumber || '').replace(/\D/g, '') ? `https://wa.me/${String(contact.whatsappNumber).replace(/\D/g, '')}` : '');
    const socialLinks = [
        { key: 'facebook', label: 'Facebook', url: social.facebook, icon: FaFacebookF },
        { key: 'instagram', label: 'Instagram', url: social.instagram, icon: FaInstagram },
        { key: 'tiktok', label: 'TikTok', url: social.tiktok, icon: FaTiktok },
        { key: 'twitter', label: 'X', url: social.twitter, icon: FaXTwitter },
        { key: 'youtube', label: 'YouTube', url: social.youtube, icon: FaYoutube },
        { key: 'whatsapp', label: 'WhatsApp', url: whatsapp, icon: FaWhatsapp },
        { key: 'linkedin', label: 'LinkedIn', url: social.linkedin, icon: FaLinkedinIn },
    ].filter(({ url }) => typeof url === 'string' && /^https?:\/\//i.test(url));
    const legalLinks = [
        { key: 'privacyPolicy', slug: 'privacy', label: 'Privacy Policy' },
        { key: 'termsAndConditions', slug: 'terms', label: 'Terms and Conditions' },
        { key: 'returnPolicy', slug: 'returns', label: 'Returns & Refunds' },
        { key: 'shippingPolicy', slug: 'shipping', label: 'Shipping & Delivery' },
        { key: 'cancellationPolicy', slug: 'cancellation', label: 'Cancellation Policy' },
        { key: 'cookiePolicy', slug: 'cookies', label: 'Cookie Policy' },
    ].filter(({ key }) => String(legal[key] || '').trim());

    return <footer className="border-t border-stone-200 bg-stone-950 text-stone-300"><div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8"><div><p className="text-lg font-semibold text-white">{general.storeName || siteConfig.name}</p><p className="mt-2 max-w-sm text-sm leading-6 text-stone-400">{general.tagline || general.description || siteConfig.tagline}</p></div><div><h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Quick navigation</h3><div className="mt-3 space-y-2 text-sm"><Link href="/" className="block hover:text-white">Home</Link><Link href="/products" className="block hover:text-white">Shop</Link><Link href="/categories" className="block hover:text-white">Categories</Link><Link href="/about" className="block hover:text-white">About</Link></div></div><div><h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Customer support</h3><div className="mt-3 space-y-2 text-sm"><Link href="/contact" className="block hover:text-white">Help centre</Link><Link href="/faqs" className="block hover:text-white">FAQs</Link>{supportEmail ? <a href={`mailto:${supportEmail}`} className="block break-all hover:text-white">Email support</a> : null}{contact.businessPhone ? <a href={`tel:${String(contact.businessPhone).replace(/[^+0-9]/g, '')}`} className="block hover:text-white">Call support</a> : null}</div></div><div><h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Social</h3>{socialLinks.length ? <div className="mt-3 flex flex-wrap gap-2">{socialLinks.map(({ key, label, url, icon: Icon }) => <a key={key} href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-700 text-stone-300 transition hover:border-amber-400 hover:text-amber-300"><Icon aria-hidden="true" /></a>)}</div> : <p className="mt-3 text-sm text-stone-500">No social links configured.</p>}</div>{legalLinks.length ? <div><h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Legal</h3><div className="mt-3 space-y-2 text-sm">{legalLinks.map(({ slug, label }) => <Link key={slug} href={`/legal/${slug}`} className="block hover:text-white">{label}</Link>)}</div></div> : null}</div></footer>;
}

export default function Layout({ children, siteSettings }) {
    return (
        <AuthProvider>
            <CartProvider>
                <ToastProvider>
                    <div className="flex min-h-screen flex-col">
                        <NavBar siteSettings={siteSettings} />
                        <div className="flex-1">{children}</div>
                        <Footer siteSettings={siteSettings} />
                        <div className="sticky bottom-0 z-20 border-t border-stone-200 bg-white px-3 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] sm:hidden">
                            <div className="flex items-center justify-between">
                                <Link href="/" className="flex flex-1 flex-col items-center text-xs text-stone-600">🏠<span>Home</span></Link>
                                <Link href="/products" className="flex flex-1 flex-col items-center text-xs text-stone-600">🛍️<span>Products</span></Link>
                                <Link href="/categories" className="flex flex-1 flex-col items-center text-xs text-stone-600">🗂️<span>Categories</span></Link>
                                <Link href="/cart" className="flex flex-1 flex-col items-center text-xs text-stone-600">🛒<span>Bag</span></Link>
                            </div>
                        </div>
                    </div>
                </ToastProvider>
            </CartProvider>
        </AuthProvider>
    );
}
