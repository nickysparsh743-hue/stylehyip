# SEO Overview

## 1. Overview

SEO Overview calculates a dashboard-level view of storefront search readiness by inspecting active products, categories, public settings, metadata, sitemap, robots configuration, Search Console, and Analytics configuration.

## 2. Access and Navigation

- **Module:** SEO Overview
- **Route:** `/admin/seo`
- **Navigation:** Admin Dashboard → **SEO Overview**
- **Permission:** Active administrator.

## 3. Interface Overview

- **Manage SEO settings** link.
- Summary cards for completeness, published products, SEO titles, missing descriptions, missing ALT text, category SEO gaps, missing metadata, sitemap, Search Console, and Analytics.
- Content quality recommendations section.
- Needs Attention links for products and categories.

## 4. Features and Capabilities

- Calculate an approximate SEO completeness score.
- Count missing product/category metadata.
- Identify missing image ALT text.
- Identify duplicate or short product descriptions.
- Link to product/category editing pages.
- Check sitemap and public metadata status.
- Check Search Console verification and GA4 configuration.

## 5. Step-by-Step User Guide

1. Open `/admin/seo`.
2. Review SEO completeness and summary cards.
3. Select product/category cards to edit records.
4. Use **Manage SEO settings** for global defaults.
5. Open the sitemap link to inspect public routes.
6. Re-run the overview after edits.

## 6. Available Actions

- Navigate to Products or Categories.
- Manage global SEO settings.
- Inspect sitemap status.
- Review missing ALT text and incomplete metadata recommendations.

## 7. Data and Integrations

- **Database:** `products`, `categories`, `site_configuration`.
- **Public routes:** Sitemap, robots, layout metadata, product/category metadata.
- **External services:** Google Search Console verification and Google Analytics 4 measurement ID fields.
- **Related modules:** Products, Categories, Settings.

## 8. Status Definitions

- **SEO completeness:** Computed percentage from available title, description, keyword, image, canonical, and default SEO fields.
- **Sitemap Active:** Dynamically generated sitemap route exists.
- **Configured/Not configured:** Search Console or GA4 value exists in settings/environment or not.

## 9. Permissions and Security

- Page data is read with an authenticated Supabase server client.
- Admin layout requires active administrator access.
- Verification and analytics IDs are public configuration values, not secrets.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| SEO score remains low | Missing title/description/keywords/ALT/OG fields | Complete product, category, and Settings fields |
| Search Console not configured | Verification value absent | Add verification value in Settings |
| GA4 not configured | Measurement ID absent | Add a valid `G-...` ID |
| Sitemap missing pages | Page/config record is inactive or empty | Publish record and verify sitemap route |

## 11. Best Practices

- Use factual descriptions and unique titles.
- Add ALT text for meaningful images.
- Keep canonical URLs aligned to the production domain.
- Verify search copy against current business data.

## 12. Known Limitations

- SEO completeness is a weighted completeness heuristic, not a guarantee of ranking.
- Duplicate-description detection is text-based and may miss semantic duplicates.
- The module does not run a crawler or index-ranking analysis.
- Robots and sitemap behavior depend on saved configuration and route implementation.
