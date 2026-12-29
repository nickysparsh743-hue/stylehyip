# Support Email Templates

## 1. Overview

Support Email Templates manages category-specific outbound email content for customer support enquiries. It configures administrator notifications, customer acknowledgements, notification recipients, placeholders, and sending availability.

## 2. Access and Navigation

- **Module:** Support Email Templates
- **Route:** `/admin/support/templates`
- **Navigation:** Admin Dashboard → **Support Email Templates**
- **Permission:** Active administrator.

## 3. Interface Overview

- Sender configuration status banner.
- Category navigation.
- Administrator subject and message fields.
- Customer subject and acknowledgement fields.
- Expected-response guidance.
- Administrator/customer enable checkboxes.
- Delivery configuration fields.
- Customer/Admin preview modes.
- Restore default and Save buttons.

## 4. Features and Capabilities

- Customize template content by support category.
- Enable or disable administrator notifications.
- Enable or disable customer acknowledgements globally and per category.
- Configure administrator notification recipient.
- Restore default templates.
- Preview text with sample placeholder values.
- View server-side sender configuration status.

## 5. Step-by-Step User Guide

### Edit a template

1. Open `/admin/support/templates`.
2. Select a category.
3. Update subject and message fields.
4. Set expected response guidance.
5. Enable or disable either email type.
6. Preview using Customer or Admin mode.
7. Select **Save template settings**.

### Configure delivery

1. Enter a valid administrator notification email or leave it blank to use configured fallback values.
2. Choose whether acknowledgements are enabled by default.
3. Confirm that Resend sender configuration is present.

## 6. Available Actions

- Save category template.
- Reset category template to defaults.
- Toggle administrator email.
- Toggle customer acknowledgement.
- Preview with sample placeholders.

## 7. Data and Integrations

- **Database:** `support_email_templates`, `support_email_settings`.
- **API:** `GET/PUT /api/admin/support/templates`.
- **External service:** Resend.
- **Server environment:** `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and optional `CONTACT_ADMIN_EMAIL`.
- **Related module:** Customer Support Enquiries.

## 8. Status Definitions

- **Sender configured:** Both Resend API key and sender address environment variables are present.
- **Sender unavailable:** One or both server environment values are missing.
- **Sent/failed/pending/disabled:** Delivery states shown in enquiry and message records.

## 9. Permissions and Security

- The API requires an active administrator.
- Credentials remain server-side and are not returned to the browser.
- Template values are cleaned and plain text is escaped before sending.
- Recipient email addresses are validated.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Sender banner warns configuration missing | Resend environment variables are absent | Configure server environment variables |
| Save validation fails | Empty required subject/body or invalid recipient | Complete required fields and use a valid email |
| Customer acknowledgement not sent | Disabled globally or for category | Enable both global and category settings |

## 11. Best Practices

- Test a preview before saving.
- Use placeholders consistently.
- Keep customer-facing language factual and concise.
- Verify the notification recipient before enabling support email delivery.

## 12. Known Limitations

- No test-send button is implemented.
- HTML is escaped as text rather than accepting rich HTML templates.
- Placeholder preview values are examples and do not represent live customer data.
