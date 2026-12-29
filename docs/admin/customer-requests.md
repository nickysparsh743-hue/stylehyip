# Customer Requests

## 1. Overview

Customer Requests manages applications submitted through the public customer account-request workflow. It supports approval, decline, and cancellation, and approval creates or completes a secure activation invitation.

## 2. Access and Navigation

- **Module:** Customer Requests
- **Route:** `/admin/customer-requests`
- **Navigation:** Admin Dashboard → **Customer Requests**
- **Permission:** Active administrator.

## 3. Interface Overview

- Applicant search field.
- Status filter: All, Pending, Approved, Declined, Cancelled.
- Refresh button.
- Request cards showing name, email, phone, submission date, message, and status.
- Pending requests expose Approve, Decline, and Cancel actions.

## 4. Features and Capabilities

- Search applicants by name, email, or phone.
- Filter by request status.
- Approve pending requests and send activation invitations.
- Decline pending requests with an optional reason.
- Cancel pending requests.
- Prevent re-review once a request has left pending status.

## 5. Step-by-Step User Guide

### Review a request

1. Open `/admin/customer-requests`.
2. Search or filter the request list.
3. Open an applicant card and review the submitted message.
4. Choose Approve, Decline, or Cancel.

### Approve

1. Select **Approve**.
2. Confirm activation invitation creation.
3. Verify that the invitation was sent successfully.

### Decline or cancel

1. Select **Decline** or **Cancel**.
2. For decline, enter an optional reason in the prompt.
3. Confirm the status update.

## 6. Available Actions

| Action | Effect |
|---|---|
| Approve | Creates or reuses an activation invitation and changes request status to approved |
| Decline | Changes status to declined and stores an optional reason |
| Cancel | Changes status to cancelled |

## 7. Data and Integrations

- **Database:** `customer_requests`, `customer_invitations`, `profiles`, `account_activity_logs`.
- **API:** `GET/PATCH /api/admin/customer-requests`.
- **External integration:** Supabase Auth and invitation email delivery.
- **Related modules:** Customers, Invitations, Administrators.

## 8. Status Definitions

- **Pending:** Submitted and awaiting administrator review.
- **Approved:** Activation invitation flow completed or created successfully.
- **Declined:** Administrator rejected the request.
- **Cancelled:** Request was withdrawn or canceled by an administrator.

## 9. Permissions and Security

- Only active administrators can review requests.
- A request can only be reviewed while pending.
- Approval verifies duplicate Auth profiles and existing invitations.
- Failures to send an invitation leave a retryable administrative note on the request.

## 10. Troubleshooting

| Issue | Possible cause | Solution |
|---|---|---|
| Approval fails | Existing active account, duplicate email, or email delivery failure | Check Customers and Invitations; resolve the account or delivery issue |
| Request cannot be re-reviewed | It is already approved, declined, or cancelled | Review the current status and activity log |
| Applicant not found | Search or status filter too restrictive | Clear filters and refresh |

## 11. Best Practices

- Verify applicant details before approving.
- Use decline reasons consistently.
- Do not approve duplicate addresses or emails without checking for an existing account.
- Review failed approval notes because invitation delivery may need to be retried.

## 12. Known Limitations

- The interface is card-based rather than a paginated table.
- The public request workflow uses separate fields for full name, email, phone, and message.
- No direct bulk approval or bulk decline action is implemented.
