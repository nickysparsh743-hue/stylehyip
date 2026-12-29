# Administrators

## 1. Overview

Administrators shows profiles with the `admin` role and permits removal of administrator access. The module is a role-management view rather than a separate administrator database.

## 2. Access and Navigation

- **Module:** Administrators
- **Route:** `/admin/administrators`
- **Navigation:** Admin Dashboard → **Administrators**
- **Permission:** Active administrator.

## 3. Interface Overview

- Refresh button.
- Grid of administrator cards.
- Card fields: name, email, registration date.
- Remove administrator access button.

## 4. Features and Capabilities

- List active administrator-role profiles.
- Remove administrator access after a reason and confirmation.
- Refresh the list.

## 5. Step-by-Step User Guide

1. Open `/admin/administrators`.
2. Review each administrator card.
3. To remove access, select **Remove administrator access**.
4. Enter a reason in the prompt.
5. Confirm the action.

## 6. Available Actions

| Action | Result |
|---|---|
| Remove administrator access | Changes profile role to `customer` and records administrator activity |

## 7. Data and Integrations

- **Database:** `profiles`, `account_activity_logs`.
- **API:** `GET /api/admin/users?role=admin`; `PATCH /api/admin/users`.
- **Related module:** Customers and Account Activity Logs.

## 8. Status Definitions

- A listed administrator has a profile role of `admin` regardless of whether additional account status checks are displayed here.
- Removal changes role only; it does not delete the account.

## 9. Permissions and Security

- Active administrators can view the list.
- Administrators cannot remove or restrict their own administrator access through the shared users API.
- A reason is required by the page prompt and passed to role-change activity logging.

## 10. Troubleshooting

| Issue | Possible cause | Solution |
|---|---|---|
| Administrator missing | Profile role changed or account deleted | Inspect Customers and profiles |
| Removal fails | Attempted own-account removal or authorization issue | Ask another administrator |

## 11. Best Practices

- Retain at least two verified administrators for operational continuity.
- Record clear role-change reasons.
- Review Account Activity Logs after access changes.

## 12. Known Limitations

- No separate administrator creation workflow exists on this page.
- Administrator creation is performed through the Customers invitation workflow with the `admin` role or role-change operations.
- No pagination or search is implemented on this page.
