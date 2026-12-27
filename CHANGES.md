# Bandjluxe Storefront Improvements

## Branch

- `8-improve-the-bandjluxe-storefront-experience`

## Storefront Experience

- Added a persistent mobile bottom navigation with Home, Products, Categories, and Bag destinations.
- Added and preserved the top navigation search, notification, cart, and hamburger controls.
- Implemented an accessible mobile drawer with Escape/outside-click closing, focus handling, overlay, scroll locking, and active-link indicators.
- Kept the bottom navigation and hamburger drawer independent of each other and prevented the drawer and WhatsApp button from overlapping it.
- Added safe-area-aware bottom and WhatsApp spacing for narrow mobile devices.

## Admin and Public Content Integration

- Integrated admin-managed legal links into the footer.
- Integrated configured social links into the footer with safe external links and recognizable brand icons.
- Added the configured WhatsApp floating contact button and predefined friendly message.
- Added About Us content administration to the existing site settings JSON configuration and upgraded the public About page to render published rich text and images.
- Reused `support_faq_entries` for published FAQs on the homepage and added a complete `/faqs` page.
- Updated sitemap and revalidation behavior for About and FAQ content.

## Icon System

- Added `lucide-react` for general interface icons.
- Standardized outline icons at 22–24px in mobile navigation, 20–22px on desktop, and 16–18px for small actions.
- Used the Lucide `House`, `ShoppingBag`, `LayoutGrid`, `Search`, `Bell`, and `Menu` icons for the storefront navigation.
- Used gold cart and unread notification badges and gold active navigation accents.
- Retained `react-icons` only for official social, Facebook, WhatsApp, and other brand icons.
- Removed interface emojis and replaced homepage feature and product interface symbols with Lucide icons.

## Responsive and Accessibility Work

- Verified the storefront layout at 320px, 375px, 390px, 430px, 768px, 1024px and 1440px widths.
- Added active navigation state and improved icon, badge, hit-target and overflow behavior.
- Preserved meaningful accessibility labels, FAQ button semantics, drawer keyboard behavior and external-link security.

## Testing

- ESLint: passed with 0 errors; existing Next.js `<img>` warnings remain.
- Unit tests: 47 passed.
- Production build: passed.
- Playwright end-to-end suite: 58 passed.
