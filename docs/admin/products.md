# Products

## 1. Overview

The Products module manages the public catalog. Administrators create and edit product names, descriptions, prices, stock, categories, images, active state, featured state, and SEO metadata.

## 2. Access and Navigation

- **Module:** Products
- **Route:** `/admin/products`
- **Navigation:** Admin Dashboard → **Products**
- **Alternative route:** `/admin/products/new` exists in application routing and is linked from Products.
- **Permission:** Active administrator.

## 3. Interface Overview

- Page title and **Add product** link.
- Product create/edit form.
- Fields for catalog, inventory, category, image, and SEO data.
- Product list loaded from the products API.
- Edit and Delete actions.
- Image uploader and optional image URL paste support.

## 4. Features and Capabilities

- Create products.
- Edit products.
- Delete products.
- Select categories.
- Set price and stock.
- Set SKU and low-stock threshold.
- Upload or paste a product image.
- Set featured and active state.
- Configure SEO title, meta description, focus keyword, ALT text, canonical URL, and OG image.

## 5. Step-by-Step User Guide

### Create a product

1. Open `/admin/products` and select **Add product** or use the create form.
2. Enter name, slug, category, description, price, stock, and threshold.
3. Upload or paste an image URL.
4. Complete SEO fields in the expanded sections if needed.
5. Select the featured or active options.
6. Submit the form.

### Edit a product

1. Select **Edit** on the product row/card.
2. Update fields and submit.
3. The image uploader removes or replaces the old image where storage deletion succeeds.

### Delete a product

1. Select **Delete**.
2. Confirm the prompt.
3. Deletion fails if the product is referenced by orders, inventory history, or another protected dependency.

## 6. Available Actions

- Add, edit, delete, upload image, featured toggle, and active/archive state.
- SEO metadata fields are stored for public product pages and search previews.

## 7. Data and Integrations

- **Database:** `products`, `categories`, `inventory`, `order_items`, `inventory_movements`.
- **APIs:** `GET/POST/PUT/DELETE /api/products`.
- **Storage:** Product images use Supabase Storage bucket and existing public product-images folder rules.
- **Related modules:** Categories, Inventory, Orders, SEO Overview.

## 8. Status Definitions

- **Active:** Product can be returned by public product queries.
- **Inactive/archived:** Not shown in normal public catalog queries.
- **Featured:** Included as featured catalog where homepage or product filters request it.
- **Low/out of stock:** Determined from authoritative inventory data and low-stock threshold.

## 9. Permissions and Security

- Public product reads are permitted for active products.
- Create, update, and delete require an active administrator.
- Product image access and upload rules are enforced through Supabase Storage policies.
- Input validation prevents invalid prices, stock, threshold, and required identifiers.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Product delete fails | Existing order or inventory reference | Keep or deactivate the product instead of deleting |
| Image missing | Upload or storage public URL issue | Re-upload or verify the image URL and Storage bucket |
| Stock mismatch | Legacy products.stock versus inventory table | Use Inventory as authoritative and refresh |
| Duplicate slug rejected | Slug must be unique | Choose a unique SEO slug |

## 11. Best Practices

- Use stable, lowercase, hyphenated slugs.
- Enter accurate prices and stock only after verification.
- Add ALT text and useful metadata.
- Avoid deleting products with historical sales; deactivate when supported.

## 12. Known Limitations

- The separate `/admin/products/new` route implementation should be verified for the exact fields before use; the main Products page already provides create/edit forms.
- Search and category filtering are public API options, while the visible Products form does not provide a dedicated full admin search interface.
