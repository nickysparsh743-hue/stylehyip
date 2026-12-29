# Customer Support Enquiries

## 1. Overview

Customer Support Enquiries provides the operational inbox for website support submissions. Administrators can review complete request details, assign work, change status, add private notes, and email replies.

## 2. Access and Navigation

- **Module:** Customer Support Enquiries
- **Route:** `/admin/support/enquiries`
- **Navigation:** Admin Dashboard → **Customer Support Enquiries**
- **Permission:** Active administrator.

## 3. Interface Overview

- Summary cards for total, new, pending, resolved, and top category.
- Category counts.
- Search and category/status filters.
- Paginated enquiry list, 50 enquiries per page.
- Detail panel with customer, request, delivery state, assignment, activity, and reply forms.
- Deep-link support for `?id=<enquiry-id>`.

## 4. Features and Capabilities

- Search by customer name, email, reference, or subject.
- Filter by category and status.
- Assign an active administrator.
- Change enquiry status.
- Add internal-only notes.
- Send customer email replies through Resend.
- View administrator and customer email delivery status.
- Review enquiry messages and activity.

## 5. Step-by-Step User Guide

### Review an enquiry

1. Open `/admin/support/enquiries`.
2. Search or filter the list.
3. Select an enquiry card.
4. Read the customer message, category, order number, and submitted date.

### Assign or update status

1. Select an enquiry.
2. Choose an active administrator in **Assigned administrator**.
3. Choose a status in **Status**.

### Add an internal note

1. Enter at least two characters in **Internal note**.
2. Select **Add internal note**.
3. The note appears in enquiry activity and is marked internal.

### Reply by email

1. Enter at least two characters in **Reply to customer**.
2. Select **Send email reply**.
3. Wait for the provider result.
4. If delivery fails, the activity record is marked failed and the interface provides an error message.

## 6. Available Actions

| Action | Result |
|---|---|
| Status change | Updates workflow state |
| Assign | Associates an active administrator |
| Internal note | Stores a private enquiry message |
| Reply | Emails the customer and stores sent/failed delivery state |

## 7. Data and Integrations

- **Database:** `support_enquiries`, `support_enquiry_messages`, `profiles`.
- **APIs:** `GET/PATCH /api/admin/support/enquiries`.
- **External integration:** Resend for email replies.
- **Related modules:** Email Templates, Help Center FAQs, support public contact hub.

## 8. Status Definitions

The module uses the application's support status list, which should be treated exactly as defined by the UI/API. Typical verified states include:

- New
- Open
- In Progress
- Awaiting Customer Response
- Resolved
- Closed

## 9. Permissions and Security

- Only active administrators are permitted.
- Internal notes are stored with visibility `internal` and are not intended for customer delivery.
- Reply bodies are constrained and sent through a server-side Resend adapter.
- Customer email addresses and message contents must be handled as confidential data.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Reply fails | Missing Resend configuration or provider rejection | Verify `RESEND_API_KEY` and `RESEND_FROM_EMAIL`, then retry |
| Reply marked sent but record error | Email sent but activity insert failed | Check provider status and enquiry activity before retrying |
| Assignment rejected | User is not active admin | Choose one of the active administrators returned by the API |
| Enquiry details missing | Deleted or invalid enquiry ID | Return to list and refresh |

## 11. Best Practices

- Assign ownership before work begins.
- Keep internal notes factual and avoid duplicate replies.
- Verify order number and customer identity before discussing order details.
- Never ask for M-Pesa PIN or password information.

## 12. Known Limitations

- Search and status filters operate in the API with a 50-item page size.
- The interface does not provide a bulk status, assignment, or reply action.
- Email delivery retries depend on the existing provider configuration and database status.

## Reference Generation

New customer enquiries receive a reference in the form `STY-` plus a date and ten-character random suffix, for example `STY-261229-ABC123DEF4`. This reference is used in email subjects and administrator navigation links.
