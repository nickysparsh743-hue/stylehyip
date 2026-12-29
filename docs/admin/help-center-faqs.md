# Help Center FAQs

## 1. Overview

Help Center FAQs manages customer-facing questions and answers displayed on the public Contact and FAQ areas. Administrators control category, display order, answer content, publication state, and related-question links.

## 2. Access and Navigation

- **Module:** Help Center FAQs
- **Route:** `/admin/support/faqs`
- **Navigation:** Admin Dashboard → **Help Center FAQs**
- **Permission:** Active administrator.

## 3. Interface Overview

- Create/edit FAQ form.
- Category dropdown.
- Display order field.
- Question and answer fields.
- Related-question checkboxes, limited to 10.
- Published toggle.
- Search field.
- Article cards with Edit and Delete actions.

## 4. Features and Capabilities

- Create FAQ articles.
- Edit existing articles.
- Delete articles after confirmation.
- Activate or hide articles.
- Sort articles by category and display order.
- Link up to 10 related questions.
- Search the administrative article list.

## 5. Step-by-Step User Guide

### Create an article

1. Open `/admin/support/faqs`.
2. Choose a category.
3. Enter a display order.
4. Enter a question of at least five characters.
5. Enter a factual answer.
6. Select related questions if needed.
7. Keep **Published to customers** selected or clear it to hide the article.
8. Select **Create article**.

### Edit or delete

1. Select **Edit** on an article.
2. Change fields and select **Save article**.
3. To delete, select **Delete** and confirm.

## 6. Available Actions

- Create, edit, publish, hide, search, and delete.
- Related-question links are references to existing FAQ IDs.

## 7. Data and Integrations

- **Database:** `support_faq_entries`.
- **API:** `GET/POST/PATCH/DELETE /api/admin/support/faqs`.
- **Public integration:** Contact and FAQs pages load active entries.

## 8. Status Definitions

- **Published:** `is_active=true`; public FAQ areas can display the entry.
- **Hidden:** `is_active=false`; remains stored but is excluded from public active queries.

## 9. Permissions and Security

- Only active administrators can manage FAQs.
- The API validates category, question length, answer content, sort order, active state, and related IDs.
- FAQ content should be reviewed for accuracy because it is public-facing.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Article is not visible | It is hidden or the public query is not refreshed | Set Published to customers and refresh the public page |
| Duplicate warning | A question/category combination already exists | Revise wording or edit the existing article |
| Related question unavailable | Existing article is the one being edited or list limit reached | Save another article or remove an existing link |

## 11. Best Practices

- Use clear, customer-oriented wording.
- Avoid unconfirmed delivery, refund, or payment promises.
- Use display order consistently.
- Remove outdated articles rather than retaining conflicting answers.

## 12. Known Limitations

- No rich-text editor is implemented; answers are submitted as text fields.
- Related links are limited to 10 existing entries.
- No drag-and-drop ordering interface is implemented.
