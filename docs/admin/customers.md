# Customers

## 1. Overview

The Customers module lists registered Supabase profiles and combines profile information with authentication, invitation, approval, and activity state. Administrators use it to find accounts, view customer details, send activation or reset emails, suspend or deactivate accounts, change roles, and invite users.

## 2. Access and Navigation

- **Module:** Customers
- **Route:** `/admin/users`
- **Navigation:** Admin Dashboard → **Customers**
- **Permission:** Active administrator. The page layout and `/api/admin/users` require administrator access.

## 3. Interface Overview

- **Header:** Customers title and **Invite customer** button.
- **Filters:** Name/email/phone search, role, account status, newest/oldest sorting, and refresh.
- **Table:** Customer, role, status, registration date, and last login.
- **Pagination:** 10 accounts per page with Previous, Next, and page position.
- **Customer drawer:** A right-side drawer opens account details, addresses, shopping summary, and available account actions.
- **Invitation modal:** Email, full name, phone, and customer/administrator role.

## 4. Features and Capabilities

- Search local account results by name, email, or phone.
- Filter by `customer` or `admin` role and account status.
- Sort by registration date.
- Review addresses and shopping summary.
- Send activation or password reset emails.
- Suspend, deactivate, restore, or permanently delete accounts.
- Grant or remove administrator access.
- Invite a new customer or administrator by email.

## 5. Step-by-Step User Guide

### Find a customer

1. Open `/admin/users`.
2. Enter a name, email, or phone in Search.
3. Optionally choose role or status filters.
4. Change newest/oldest sorting if needed.
5. Select Next or Previous to change pages.

### View account details

1. Select a table row.
2. Review personal information, saved addresses, shopping summary, and order status details in the drawer.
3. Select **Close** when finished.

### Invite a user

1. Select **Invite customer**.
2. Enter a valid email and full name.
3. Enter a phone number if available.
4. Choose Customer or Administrator.
5. Confirm the prompt and select **Send invitation**.

### Reset or activate a customer

1. Open the customer drawer.
2. Use **Send Password Reset Email** for an active customer.
3. For a pending verified account, use **Send Password Setup Invitation** or **Resend Activation Invitation**.

## 6. Available Actions

| Action | Requirements | Result |
|---|---|---|
| Send activation invitation | Approved customer awaiting password setup | Secure setup invitation is sent |
| Resend activation | Existing pending invitation | Previous link stops working and a new invitation is created |
| Password reset | Active customer account | Supabase password-reset email is sent |
| Suspend/block | Reason; not your own administrator account | Account status becomes blocked and authentication ban is applied |
| Deactivate/ban | Reason and optional admin notes | Account becomes banned/deactivated |
| Unblock/restore | Existing restricted account | Account status and authentication ban are restored to active |
| Delete | Explicit confirmation | Profile is marked deleted and Supabase auth user is deleted |
| Change role | Reason for role_customer; protected for own account | Profile role changes between customer and admin |

## 7. Data and Integrations

- **Database:** `profiles`, `customer_invitations`, `customer_requests`, `addresses`, `orders`, `order_items`, and Supabase Auth.
- **API:** `GET/PATCH/POST /api/admin/users`, `GET /api/admin/customers/[id]`.
- **External integration:** Supabase Auth for invitations and password-reset emails.
- **Related modules:** Invitations, Customer Requests, Administrators, and Account Activity Logs.

## 8. Status Definitions

- **Active:** Profile is active and password setup is considered complete.
- **Invitation Sent:** Pending activation invitation is not expired.
- **Password Not Set:** Approved account exists but password setup is incomplete.
- **Pending Approval:** Account has not been approved through a request workflow.
- **Suspended:** Temporarily or duration-based authentication restriction.
- **Deactivated:** Banned profile and authentication state.

## 9. Permissions and Security

- Administrator routes and APIs must verify role, active status, account status, and deleted state.
- Administrators cannot remove or restrict their own administrator access.
- Sensitive actions require confirmation prompts.
- Deletion is destructive and cannot be undone in this interface.
- Direct RLS enforcement includes administrator checks and user-owned profile protections.

## 10. Troubleshooting

| Issue | Possible cause | Recommended solution |
|---|---|---|
| Account is missing | Supabase Auth/profile data mismatch | Verify both Auth and `profiles` records |
| Invitation not sent | Invalid email or existing account/pending invitation | Check for duplicate Auth account or pending invitation |
| Reset email unavailable | Customer is suspended, banned, deleted, or not active | Restore the account before resetting |
| Role change rejected | Attempting to change your own administrator access | Ask another administrator to make the change |
| Details drawer cannot load | API or account lookup failure | Refresh and verify account authorization |

## 11. Best Practices

- Confirm an account's identity before suspension or deletion.
- Prefer suspension or role changes over deletion when reversible options exist.
- Record a clear reason for restricted access.
- Verify that customer information in the profile matches the submitted request.
- Use password reset rather than manually changing credentials.

## 12. Known Limitations

- Search and sorting occur in the loaded result set rather than server-side pagination.
- The UI does not display bulk account actions.
- Permanent deletion calls Supabase Auth deletion and also marks/deletes profile state; downstream customer data may remain under its retention or foreign-key rules.
