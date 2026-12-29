# Settings

## 1. Overview

Settings manages the singleton public-site configuration stored in `site_configuration`. It controls identity, contact details, social links, homepage content, About content, SEO, legal documents, and shipping information.

## 2. Access and Navigation

- **Module:** Settings
- **Route:** `/admin/settings`
- **Navigation:** Admin Dashboard → **Settings**
- **Permission:** Active administrator.

## 3. Interface Overview

- Sidebar/tab navigation: General, Contact, Social, About, Homepage, SEO, Legal, Shipping.
- Unsaved changes indicator.
- Section fields and image upload controls.
- Save changes button.
- Loading and load-error states.

## 4. Features and Capabilities

- General: store name, tagline, description, logo, favicon, website URL, currency, timezone.
- Contact: emails, phone, WhatsApp, address, city/county, support hours.
- Social: Facebook, Instagram, TikTok, X, YouTube, WhatsApp, LinkedIn URLs.
- About: publish state, eyebrow, title, subtitle, description, mission, vision, values, image, and up to 12 ordered sections.
- Homepage: hero content and images, announcement, button content/link, featured-category visibility toggles.
- SEO: title, description, keywords, author, canonical URL, card type, OG fields, Analytics ID, Search Console verification, robots settings.
- Legal: privacy, terms, returns, shipping, cancellation, cookie policy.
- Shipping: locations, timelines, charges, processing, tracking, delay, address update, unavailable-recipient guidance.

## 5. Step-by-Step User Guide

1. Open `/admin/settings`.
2. Select a section.
3. Update fields or upload/remove images.
4. Review the unsaved changes indicator.
5. Select **Save changes**.
6. Refresh public pages or wait for revalidation when testing.

### About page

1. Select **About**.
2. Set publication status.
3. Enter title, subtitle, description, mission, vision, and values.
4. Add up to 12 ordered sections.
5. Upload or enter the main image URL and ALT text.
6. Save.

### Legal documents

1. Select **Legal**.
2. Enter or update each supported document.
3. Save. Empty documents remain unpublished and should not appear as linked footer content.

## 6. Available Actions

- Save section.
- Upload/replace/remove supported settings images.
- Add/remove About sections.
- Toggle homepage/About/robots options.

## 7. Data and Integrations

- **Database:** `site_configuration.settings` JSON in singleton row ID 1.
- **API:** `GET/PUT /api/site-settings`.
- **Public integration:** Layout, homepage, footer, About, legal, robots, sitemap, and metadata consumers.
- **Storage:** Supabase public product-images bucket for settings folder uploads.

## 8. Status Definitions

- **Unsaved changes:** Current section differs from loaded initial data.
- **Published About:** About page is visible; unpublishing suppresses public indexing and shows an unavailable message.
- **Configured legal document:** Nonempty content appears on its public route and in footer/sitemap where implemented.

## 9. Permissions and Security

- Only active administrators can save settings.
- Public reads are allowed for the singleton configuration.
- URL and type validation is enforced.
- Legal and About HTML content is sanitized.
- Social links must use HTTP or HTTPS.
- Service-role credentials are never sent to the browser.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Save rejected | Invalid email, URL, Analytics ID, or unknown field | Correct validation error |
| Public change not visible | Cache/revalidation or existing browser cache | Refresh public route after successful save |
| Legal link missing | Document content is empty | Enter and save that document |
| Image upload fails | Storage role or file policy issue | Verify administrator and Storage configuration |

## 11. Best Practices

- Save one section at a time.
- Verify social URLs and public origin before saving.
- Keep legal copy accurate and approved.
- Add image ALT text.
- Do not enter service-role or secret values in settings fields.

## 12. Known Limitations

- There is no settings audit/change-history page.
- There is no publish/draft concept for each individual legal document beyond whether content is empty.
- About sections are limited to 12 entries and 10,000 characters per section content field through API validation.
