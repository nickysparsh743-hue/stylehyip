# Invitations

## 1. Overview

The Invitations module manages activation invitations sent to customer or administrator accounts. It shows invitation status and expiry and allows pending invitations to be resent or cancelled.

## 2. Access and Navigation

- **Module:** Invitations
- **Route:** `/admin/invitations`
- **Navigation:** Admin Dashboard → **Invitations**
- **Permission:** Active administrator.

## 3. Interface Overview

- Refresh action.
- Status filter: All, Pending, Accepted, Cancelled, Expired, Failed.
- Invitation cards showing name/email, phone, sent date, expiry date, status.
- Pending cards expose Resend and Cancel.

## 4. Features and Capabilities

- View invitation records.
- Filter by status.
- Refresh results.
- Resend pending invitations.
- Cancel pending invitations.
- See locally calculated expired state.

## 5. Step-by-Step User Guide

1. Open `/admin/invitations`.
2. Filter by status if needed.
3. Review recipient, sent date, and expiry date.
4. For a pending invitation, select **Resend** to replace it or **Cancel** to invalidate it.
5. Confirm the prompt before proceeding.

## 6. Available Actions

| Action | Requirement | Result |
|---|---|---|
| Resend | Status is pending | Existing link workflow is invalidated and a new invitation is generated |
| Cancel | Invitation exists | Status changes to cancelled; existing link no longer works |

## 7. Data and Integrations

- **Database:** `customer_invitations`, `profiles`, `account_activity_logs`.
- **API:** `GET/PATCH /api/admin/invitations`.
- **External integration:** Supabase Auth invitation/password setup email.

## 8. Status Definitions

- **Pending:** Invitation is active until expiry.
- **Accepted:** Recipient has completed activation.
- **Cancelled:** Administrator canceled the invitation.
- **Expired:** Pending timestamp is past expiry.
- **Failed:** Invitation delivery or processing failed.

## 9. Permissions and Security

- Active administrator access is required.
- Only pending invitations can be resent.
- Resending creates a new link and expires/inactivates the previous link by the invitation workflow.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Resend unavailable | Invitation is accepted/cancelled/expired | Create a new activation invitation from Customers or customer requests |
| Invitation appears expired | `expires_at` is in the past | Resend while it remains pending, or create a new invitation |
| Recipient cannot activate | Wrong email or expired link | Verify recipient and resend |

## 11. Best Practices

- Verify email before resending.
- Cancel unused invitations.
- Use customer request approval for the complete approval plus activation workflow.

## 12. Known Limitations

- No direct create-invitation form exists on this page; invitations originate through Customers or Customer Requests.
- No pagination is implemented on this card list.
