# Categories

## 1. Overview

Categories manages product grouping and category-level public page content. It supports names, slugs, descriptions, SEO fields, OG images, and background images.

## 2. Access and Navigation

- **Module:** Categories
- **Route:** `/admin/categories`
- **Navigation:** Admin Dashboard → **Categories**
- **Permission:** Active administrator.

## 3. Interface Overview

- Category create/edit form.
- Name and SEO slug fields.
- Collapsible Search and social preview settings.
- Description field.
- Background image uploader and URL field.
- Existing category list/cards.
- Edit, delete, and cancel-edit actions.

## 4. Features and Capabilities

- Create category.
- Edit category.
- Delete category.
- Set category SEO title, meta description, focus keyword, and OG image.
- Upload category background image.
- Paste an external or public image URL.

## 5. Step-by-Step User Guide

### Create

1. Open `/admin/categories`.
2. Enter name and slug.
3. Complete description and SEO fields.
4. Upload or paste a background image.
5. Submit.

### Edit

1. Select Edit.
2. Update fields.
3. Submit to save.

### Delete

1. Select Delete.
2. Confirm.
3. A category with referenced products or protected data is rejected.

## 6. Available Actions

- Create, edit, delete, upload background image, and configure SEO preview fields.

## 7. Data and Integrations

- **Database:** `categories`, `products`.
- **API:** `GET/POST/PUT/DELETE /api/categories`.
- **Storage:** Supabase `product-images` bucket for category images.
- **Related modules:** Products, inventory category reports, SEO Overview.

## 8. Status Definitions

- Active categories are public where their `is_active` value is true.
- A category may exist but cannot be deleted if products reference it.

## 9. Permissions and Security

- Public reads expose active categories.
- Mutations require active administrator authorization.
- Slugs should be unique; API validation catches invalid or duplicate names/slugs.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Delete rejected | Products are linked | Reassign/delete products first or keep category |
| Image not showing | Invalid URL or Storage access | Verify public URL and bucket policy |
| Duplicate slug | Another category uses the slug | Change to a unique slug |

## 11. Best Practices

- Use stable slugs before the category is linked externally.
- Keep category descriptions specific and accurate.
- Reassign products before removing a category if product history matters.

## 12. Known Limitations

- No dedicated archive toggle is shown in this page even if underlying `is_active` fields exist.
- No category-level pagination or advanced search is implemented on this page.
