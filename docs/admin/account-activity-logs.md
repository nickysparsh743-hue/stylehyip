# Account Activity Logs

## 1. Overview

Account Activity Logs records and displays account-security actions performed by administrators, including invitations, approvals, suspensions, bans, role changes, deletions, and password reset emails.

## 2. Access and Navigation

- **Module:** Account Activity Logs
- **Route:** `/admin/activity`
- **Navigation:** Admin Dashboard → **Account Activity Logs**
- **Permission:** Active administrator.

## 3. Interface Overview

- Refresh button.
- Action filter text field.
- Reverse chronological log cards.
- Each card shows action, reason, timestamp, administrator, affected account, and optional JSON details.

## 4. Features and Capabilities

- Filter exact action names.
- View administrator and account identity.
- View affected account status, phone, role, or deleted state where available.
- Inspect structured JSON details.
- Refresh records.

## 5. Step-by-Step User Guide

1. Open `/admin/activity`.
2. Enter an action such as `account_blocked` or `account_request_approved` to filter.
3. Clear the field to view all recent logs.
4. Review the reason and timestamp for each action.
5. Use Refresh after a separate account action.

## 6. Available Actions

- Filter by action.
- Refresh.
- Inspect structured details.

## 7. Data and Integrations

- **Database:** `account_activity_logs`, `profiles`, Supabase Auth users.
- **API:** `GET /api/admin/activity`.
- **Related modules:** Customers, Customer Requests, Invitations, Administrators.

## 8. Status Definitions

The `action` value identifies the event. Examples include `account_invited`, `account_request_approved`, `activation_invitation_sent`, `password_reset_email_sent`, `account_blocked`, `account_banned`, `account_restored`, `account_deleted`, and `administrator_role_changed`.

## 9. Permissions and Security

- Only active administrators can read logs.
- The API enriches logs from profiles and Auth data.
- Log records may contain account IDs and administrative reasons and should be restricted to authorized staff.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Account name unavailable | Auth or profile deleted | Review the displayed deleted/unavailable state |
| No logs returned | Action filter mismatch or no entries | Clear the filter and refresh |
| JSON details missing | Entry has no structured details | Check the reason and standard identity fields |

## 11. Best Practices

- Review sensitive account changes after a suspension or role update.
- Use consistent action reasons.
- Retain logs according to organizational policy.

## 12. Known Limitations

- The API limits records to 500 recent entries.
- The page has action filtering only, not date or administrator dropdown filters.
- No export action is implemented on this module.
