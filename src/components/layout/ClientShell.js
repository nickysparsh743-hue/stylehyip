'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CartProvider, useCart } from '@/context/CartContext';
import { AuthProvider, useAuth } from '@/lib/context/AuthContext';
import { ToastProvider } from '@/components/ui/ToastProvider';
import NotificationCenter from '@/components/notifications/NotificationCenter';
import ResponsiveImage from '@/components/ui/ResponsiveImage';
import {
    Bell, CreditCard, House, LayoutGrid, Link as LinkIcon, Menu, Package,
    Search, ShoppingBag, Truck, X,
} from 'lucide-react';
import {
    FaFacebook, FaInstagram, FaTiktok, FaTwitter, FaYoutube, FaLinkedin, FaWhatsapp,
} from 'react-icons/fa';

const primaryNavigationLinks = [
    { href: '/', label: 'Home' },
    { href: '/products', label: 'Products' },
    { href: '/categories', label: 'Categories' },
    { href: '/about', label: 'About Us' },
    { href: '/contact', label: 'Contact' },
];

const secondaryNavigationLinks = [
    { href: '/about', label: 'About Us' },
    { href: '/contact', label: 'Contact Us' },
    { href: '/contact#help-center', label: 'Help Center' },
    { href: '/faqs', label: 'FAQs' },
];

const legalLinks = [
    ['privacyPolicy', 'Privacy Policy', 'privacy'],
    ['termsAndConditions', 'Terms and Conditions', 'terms'],
    ['shippingPolicy', 'Shipping Policy', 'shipping'],
    ['returnPolicy', 'Returns and Refund Policy', 'returns'],
    ['cancellationPolicy', 'Cancellation Policy', 'cancellation'],
];

const socialPlatforms = {
    facebook: ['Facebook', FaFacebook],
    instagram: ['Instagram', FaInstagram],
    tiktok: ['TikTok', FaTiktok],
    twitter: ['X / Twitter', FaTwitter],
    youtube: ['YouTube', FaYoutube],
    linkedin: ['LinkedIn', FaLinkedin],
};

function safeExternalUrl(value) {
    try {
        const url = new URL(String(value || '').trim());
        return ['https:', 'http:'].includes(url.protocol) ? url.toString() : '';
    } catch {
        return '';
    }
}

function formatWhatsAppNumber(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    return digits.length >= 8 && digits.length <= 15 && /[1-9]/.test(digits) ? digits : '';
}

function NavBar({ siteSettings }) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();
    const { itemCount } = useCart();
    const { user, role, loading: authLoading, signOut } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const menuButtonRef = useRef(null);
    const drawerRef = useRef(null);
    const previousMenuOpen = useRef(false);
    const isAdmin = !authLoading && role?.trim()?.toLowerCase?.() === 'admin';
    const visibleLinks = isAdmin ? [...primaryNavigationLinks, { href: '/admin', label: 'Admin' }] : primaryNavigationLinks;
    const configuredLegalLinks = legalLinks.filter(([key]) => String(siteSettings?.legal?.[key] || '').trim()).map(([, label, slug]) => ({ href: `/legal/${slug}`, label }));
    const mobileSecondaryLinks = [...secondaryNavigationLinks, ...configuredLegalLinks];
    const unauthorized = searchParams.get('unauthorized') === '1';

    useEffect(() => {
        if (menuOpen) {
            const oldOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            drawerRef.current?.querySelector('button, a')?.focus();
            previousMenuOpen.current = true;
            return () => { document.body.style.overflow = oldOverflow; };
        }
        if (previousMenuOpen.current) menuButtonRef.current?.focus();
        previousMenuOpen.current = menuOpen;
    }, [menuOpen]);

    useEffect(() => {
        function closeDrawer() {
            setMenuOpen(false);
        }
        window.addEventListener('storefront:close-mobile-drawer', closeDrawer);
        return () => window.removeEventListener('storefront:close-mobile-drawer', closeDrawer);
    }, []);

    useEffect(() => {
        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                setSearchOpen(false);
            }
            if (event.key === 'Tab' && menuOpen && drawerRef.current) {
                const focusable = [...drawerRef.current.querySelectorAll('a[href], button:not([disabled])')];
                const first = focusable[0];
                const last = focusable.at(-1);
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [menuOpen]);

    function submitSearch(event) {
        event.preventDefault();
        const query = searchQuery.trim();
        router.push(query ? `/search?q=${encodeURIComponent(query)}` : '/products');
        setSearchOpen(false);
    }

    function isActive(href) {
        const target = href.split('#')[0];
        return target === '/' ? pathname === '/' : pathname === target || pathname.startsWith(`${target}/`);
    }

    return (
        <>
            {unauthorized && (
                <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
                    You are not authorized to view the admin area.
                </div>
            )}
            <div className="hidden border-b border-stone-200 bg-stone-950 px-4 py-2 text-sm text-stone-300 sm:block">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
                    <span className="flex items-center gap-2"><Truck size={16} strokeWidth={1.75} aria-hidden="true" />Delivering across Kenya</span>
                    <span className="flex items-center gap-2"><CreditCard size={16} strokeWidth={1.75} aria-hidden="true" />Pay securely with M-Pesa</span>
                    <span className="flex items-center gap-2"><Package size={16} strokeWidth={1.75} aria-hidden="true" />1-3 days nationwide delivery</span>
                </div>
            </div>
            <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/95 backdrop-blur">
                <div className="relative mx-auto flex max-w-7xl items-center gap-2 px-3 py-3 sm:gap-4 sm:px-6 sm:py-4 lg:px-8">
                    <Link href="/" className="min-w-0 flex-1 truncate text-base font-semibold tracking-[0.12em] uppercase text-stone-900 sm:flex-none sm:text-xl sm:tracking-[0.2em]" aria-label={`${siteSettings?.general?.storeName || 'Store'} home`}>
                        {siteSettings?.general?.storeLogo ? <ResponsiveImage src={siteSettings.general.storeLogo} alt={`${siteSettings.general.storeName || 'Store'} logo`} width={160} height={48} priority className="h-10 w-auto max-w-[128px] object-contain sm:max-w-[180px]" /> : siteSettings?.general?.storeName || 'Store'}
                    </Link>
                    <nav aria-label="Main navigation" className="hidden items-center gap-4 text-sm font-medium text-stone-600 xl:flex xl:gap-6">
                        {visibleLinks.map((link) => {
                            return <Link key={link.href} href={link.href} aria-current={isActive(link.href) ? 'page' : undefined} className={isActive(link.href) ? 'font-semibold text-stone-900' : 'hover:text-stone-900'}>
                                {link.label}
                            </Link>;
                        })}
                    </nav>
                    <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:ml-0">
                        <form
                            onSubmit={submitSearch}
                            className="hidden items-center gap-2 rounded-full border border-stone-300 bg-stone-50 px-3 py-2 xl:flex"
                        >
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                placeholder="Search products"
                                className="w-32 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-400"
                            />
                            <button type="submit" aria-label="Submit search" className="text-sm font-semibold text-stone-700">Search</button>
                        </form>
                        <button type="button" onClick={() => setSearchOpen((open) => !open)} aria-label={searchOpen ? 'Close search' : 'Search products'} aria-expanded={searchOpen} className="grid h-11 w-11 place-items-center rounded-full text-[#171717] transition-colors duration-200 hover:bg-stone-100 xl:hidden">
                            <Search size={22} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        {user ? <NotificationCenter /> : <Link href="/auth/login" aria-label="Notifications (sign in required)" className="grid h-11 w-11 place-items-center rounded-full text-[#171717] transition-colors duration-200 hover:bg-stone-100"><Bell size={22} strokeWidth={1.75} aria-hidden="true" /></Link>}
                        <Link href="/cart" aria-label={`Shopping bag, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`} className="relative grid h-11 w-11 place-items-center rounded-full text-[#171717] transition-colors duration-200 hover:bg-stone-100">
                            <ShoppingBag size={22} strokeWidth={1.75} aria-hidden="true" />
                            <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#C8A24C] px-1 text-[10px] font-bold leading-none text-white">{itemCount > 99 ? '99+' : itemCount}</span>
                        </Link>
                        <div className="hidden items-center gap-2 xl:flex">
                            {authLoading ? <span aria-label="Loading account" aria-busy="true" className="h-9 w-20 animate-pulse rounded-full border border-stone-200 bg-stone-100" /> : user ? <><Link href="/profile" className="rounded-full border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700 hover:text-stone-900">Profile</Link><button type="button" onClick={signOut} className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-black">Sign out</button></> : <Link href="/auth/login" className="rounded-full border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700 hover:text-stone-900">Login</Link>}
                        </div>
                        <button ref={menuButtonRef} type="button" onClick={() => setMenuOpen(true)} aria-label="Open navigation menu" aria-expanded={menuOpen} aria-controls="mobile-navigation-drawer" className="grid h-11 w-11 place-items-center rounded-full text-[#171717] transition-colors duration-200 hover:bg-stone-100 xl:hidden">
                            <Menu size={22} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                    </div>
                    {searchOpen ? <form onSubmit={submitSearch} className="absolute inset-x-0 top-full z-40 flex gap-2 border-t border-stone-200 bg-white p-3 shadow-lg xl:hidden"><label className="sr-only" htmlFor="mobile-product-search">Search products</label><input id="mobile-product-search" type="search" autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search products" className="min-w-0 flex-1 rounded-full border border-stone-300 bg-stone-50 px-4 py-3 text-sm outline-none focus:border-amber-500" /><button type="submit" className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">Search</button></form> : null}
                </div>
            </header>
            <div className={`fixed inset-x-0 top-0 bottom-[var(--mobile-bottom-nav-height)] z-50 transition-opacity duration-300 xl:hidden ${menuOpen ? 'visible opacity-100' : 'invisible pointer-events-none opacity-0'}`} aria-hidden={!menuOpen}>
                <button type="button" tabIndex={menuOpen ? 0 : -1} aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 h-full w-full cursor-default bg-black/45" />
                <aside id="mobile-navigation-drawer" ref={drawerRef} role="dialog" aria-modal="true" aria-label="Mobile navigation" inert={!menuOpen} className={`absolute inset-y-0 left-0 flex w-[88vw] max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                    <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4"><span className="truncate pr-3 text-sm font-semibold uppercase tracking-widest text-stone-900">{siteSettings?.general?.storeName || 'Menu'}</span><button type="button" onClick={() => setMenuOpen(false)} aria-label="Close navigation menu" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#171717] transition-colors duration-200 hover:bg-stone-100"><X size={22} strokeWidth={1.75} aria-hidden="true" /></button></div>
                    <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto px-4 py-5">
                        {mobileSecondaryLinks.map((link) => <Link key={link.href} href={link.href} data-drawer-link onClick={() => setMenuOpen(false)} aria-current={isActive(link.href) ? 'page' : undefined} className={`mb-1 flex min-h-12 items-center rounded-xl px-4 text-base font-medium transition ${isActive(link.href) ? 'bg-amber-50 font-semibold text-stone-950' : 'text-stone-700 hover:bg-stone-50'}`}>{link.label}</Link>)}
                        <div className="mt-5 border-t border-stone-200 pt-4">
                            {user ? <><Link href="/profile" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center rounded-xl px-4 text-base font-medium text-stone-700 hover:bg-stone-50">My account</Link><button type="button" onClick={() => { setMenuOpen(false); void signOut(); }} className="flex min-h-12 w-full items-center rounded-xl px-4 text-left text-base font-medium text-stone-700 hover:bg-stone-50">Sign out</button></> : <Link href="/auth/login" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center rounded-xl px-4 text-base font-medium text-stone-700 hover:bg-stone-50">Sign in</Link>}
                        </div>
                    </nav>
                </aside>
            </div>
        </>
    );
}

function Footer({ siteSettings }) {
    const contact = siteSettings?.contact || {};
    const supportEmail = contact.supportEmail || contact.businessEmail;
    const whatsapp = formatWhatsAppNumber(contact.whatsappNumber);
    const social = siteSettings?.social || {};
    const legal = siteSettings?.legal || {};
    const configuredSocialLinks = Object.entries(social).map(([key, value]) => {
        const [label, Icon] = socialPlatforms[key] || [key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase()), LinkIcon];
        return { key, label, Icon, href: safeExternalUrl(value) };
    }).filter((item) => item.href);
    const configuredLegalLinks = legalLinks.filter(([key]) => String(legal[key] || '').trim()).map(([key, label, slug]) => ({ key, label, href: `/legal/${slug}` }));
    const brandName = siteSettings?.general?.storeName || 'Store';
    const tagline = siteSettings?.general?.tagline;
    const address = [contact.address, contact.city, contact.county].filter(Boolean).join(', ');
    return (
        <footer className="border-t border-stone-200 bg-stone-950 text-stone-300">
            <div className="mx-auto grid max-w-7xl gap-9 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8 lg:py-14">
                <div className="sm:col-span-2 lg:col-span-1">
                    <p className="text-lg font-semibold text-white">{brandName}</p>
                    {tagline ? <p className="mt-2 max-w-xl text-sm leading-6 text-stone-400">{tagline}</p> : null}
                    <div className="mt-4 space-y-2 text-sm text-stone-400">
                        {address ? <p>{address}</p> : null}
                        {contact.businessPhone ? <a href={`tel:${contact.businessPhone}`} className="block min-h-6 hover:text-white">{contact.businessPhone}</a> : null}
                        {supportEmail ? <a href={`mailto:${supportEmail}`} className="block break-all hover:text-white">{supportEmail}</a> : null}
                    </div>
                </div>
                <div>
                    <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Shop</h2>
                    <div className="mt-3 space-y-2 text-sm">
                        <Link href="/products" className="block min-h-6 hover:text-white">All products</Link>
                        <Link href="/categories" className="block min-h-6 hover:text-white">Categories</Link>
                        <Link href="/about" className="block min-h-6 hover:text-white">About Us</Link>
                    </div>
                </div>
                <div>
                    <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Customer care</h2>
                    <div className="mt-3 space-y-2 text-sm">
                        <Link href="/contact" className="block min-h-6 hover:text-white">Contact us</Link>
                        <Link href="/contact#help-center" className="block min-h-6 hover:text-white">Help Center</Link>
                        <Link href="/faqs" className="block min-h-6 hover:text-white">FAQs</Link>
                        {whatsapp ? <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hello ${brandName}, I have a question.`)}`} target="_blank" rel="noopener noreferrer" className="block min-h-6 hover:text-white">WhatsApp</a> : null}
                    </div>
                </div>
                <div>
                    <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Policies</h2>
                    <div className="mt-3 space-y-2 text-sm">
                        {configuredLegalLinks.map((link) => <Link key={link.key} href={link.href} className="block min-h-6 hover:text-white">{link.label}</Link>)}
                        {!configuredLegalLinks.length ? <span className="text-stone-500">Policies coming soon</span> : null}
                    </div>
                </div>
                <div>
                    <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-white">Follow us</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {configuredSocialLinks.map(({ key, label, Icon, href }) => <a key={key} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="grid h-11 w-11 place-items-center rounded-full border border-white/20 text-lg text-stone-200 transition hover:border-amber-300 hover:text-amber-300"><Icon aria-hidden="true" /></a>)}
                        {!configuredSocialLinks.length ? <span className="text-sm text-stone-500">Social links coming soon</span> : null}
                    </div>
                </div>
            </div>
            <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-stone-500">© {new Date().getFullYear()} {brandName}. All rights reserved.</div>
        </footer>
    );
}

function WhatsAppFloatingButton({ siteSettings, pathname }) {
    const number = formatWhatsAppNumber(siteSettings?.contact?.whatsappNumber);
    if (!number || pathname === '/cart' || pathname.startsWith('/checkout')) return null;
    const storeName = siteSettings?.general?.storeName || 'our store';
    const href = `https://wa.me/${number}?text=${encodeURIComponent(`Hello ${storeName}, I have a question about your products.`)}`;
    return <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp" className="fixed bottom-[calc(var(--mobile-bottom-nav-height)+0.75rem)] right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-3xl text-white shadow-lg transition hover:scale-105 hover:bg-[#1fb958] focus-visible:outline-white sm:bottom-[calc(var(--mobile-bottom-nav-height)+1rem)] sm:right-6 xl:bottom-6"><FaWhatsapp aria-hidden="true" /></a>;
}

function WhatsAppButtonShell({ siteSettings }) {
    return <WhatsAppFloatingButton siteSettings={siteSettings} pathname={usePathname() || ''} />;
}

function MobileBottomNavigation() {
    const { itemCount } = useCart();
    const pathname = usePathname() || '';
    const links = [
        { href: '/', label: 'Home', Icon: House, active: pathname === '/' },
        { href: '/products', label: 'Products', Icon: ShoppingBag, active: pathname === '/products' || pathname.startsWith('/products/') || pathname === '/shop' },
        { href: '/categories', label: 'Categories', Icon: LayoutGrid, active: pathname === '/categories' || pathname.startsWith('/categories/') },
        { href: '/cart', label: 'Bag', Icon: ShoppingBag, active: pathname === '/cart' || pathname.startsWith('/checkout') },
    ];

    return (
        <nav aria-label="Primary mobile navigation" className="fixed inset-x-0 bottom-0 z-[60] grid h-[var(--mobile-bottom-nav-height)] grid-cols-4 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur xl:hidden">
            {links.map(({ href, label, Icon, active }) => <Link key={href} href={href} aria-current={active ? 'page' : undefined} onClick={() => window.dispatchEvent(new Event('storefront:close-mobile-drawer'))} className={`relative flex min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors duration-200 ${active ? 'text-[#C8A24C]' : 'text-[#777777] hover:text-[#171717]'}`}>
                {active ? <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-[#C8A24C]" /> : null}
                <span className="relative"><Icon size={22} strokeWidth={1.75} aria-hidden="true" />{label === 'Bag' && itemCount > 0 ? <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#C8A24C] px-1 text-[9px] font-bold leading-none text-white">{itemCount > 99 ? '99+' : itemCount}</span> : null}</span>
                <span className={active ? 'font-semibold' : ''}>{label}</span>
            </Link>)}
        </nav>
    );
}

export default function ClientShell({ children, siteSettings }) {
    return (
        <ToastProvider>
            <AuthProvider>
                <CartProvider>
                    <div className="flex min-h-screen flex-col bg-white pb-[var(--mobile-bottom-nav-height)] text-stone-800 xl:pb-0">
                        <Suspense fallback={null}>
                            <NavBar siteSettings={siteSettings} />
                        </Suspense>
                        <main className="flex-1">{children}</main>
                        <Footer siteSettings={siteSettings} />
                        <Suspense fallback={null}><WhatsAppButtonShell siteSettings={siteSettings} /></Suspense>
                        <Suspense fallback={null}><MobileBottomNavigation /></Suspense>
                    </div>
                </CartProvider>
            </AuthProvider>
        </ToastProvider>
    );
}
