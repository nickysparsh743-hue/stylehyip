# Manual M-Pesa Review

## 1. Overview

Manual M-Pesa Review manages customer-submitted receipts that require administrator reconciliation against merchant M-Pesa records. It provides payment attempt history and order activity before approval or rejection.

## 2. Access and Navigation

- **Module:** Manual M-Pesa Review
- **Route:** `/admin/manual-payments`
- **Navigation:** Admin Dashboard → **Manual M-Pesa Review**
- **Permission:** Active administrator.

## 3. Interface Overview

- Refresh button.
- Submission cards.
- Submitted receipt and transaction date.
- Claimed amount and phone.
- Expected order amount and customer/order identity.
- Payment attempt history.
- Verification history/audit trail.
- Verification note or rejection reason field.
- Approve and Reject buttons.

## 4. Features and Capabilities

- List payments in `awaiting_manual_verification`.
- Compare submitted receipt and customer phone with order total.
- Review all payment attempts for the order.
- Review previous manual/late review audit events.
- Approve with merchant-record evidence.
- Reject with a reason.

## 5. Step-by-Step User Guide

### Approve a valid receipt

1. Open `/admin/manual-payments`.
2. Compare the submitted receipt, amount, phone, order, and merchant record.
3. Enter at least 20 characters describing matching evidence.
4. Select **Approve verified payment**.
5. Confirm the verification prompt.

### Reject a receipt

1. Enter at least eight characters describing why it cannot be verified.
2. Select **Reject reference**.
3. The order remains unpaid or moves to the existing failed/rejected state according to server RPC rules.

## 6. Available Actions

| Action | Requirement | Result |
|---|---|---|
| Approve | 20+ character evidence note and merchant record verification | Payment/order may be marked successful/confirmed |
| Reject | 8+ character reason | Reference is rejected and recorded in audit history |

## 7. Data and Integrations

- **Database:** `payments`, `orders`, `order_activity`.
- **API:** `GET/PATCH /api/admin/manual-payments`.
- **RPC:** `review_manual_mpesa_payment`.
- **External integration:** Safaricom M-Pesa merchant records must be checked outside the application.
- **Related modules:** Orders and M-Pesa payment status.

## 8. Status Definitions

- **Awaiting Manual Verification:** Customer has submitted a receipt or manual reference.
- **Successful/Paid:** Administrator or reconciliation process has confirmed the payment.
- **Failed/Rejected:** Reference could not be verified.
- **Pending/No Response:** Another payment attempt state or unconfirmed STK attempt.

## 9. Permissions and Security

- Active administrator authorization is required.
- Approval confirmation requires a minimum evidence note.
- Supplied receipt data is a customer claim, not proof.
- Sensitive payment notes are stored in order audit/payment records and should not include PINs or passwords.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Cannot approve | Insufficient note or mismatched transaction | Verify merchant records and enter valid evidence |
| Submission missing | Payment status changed or already reviewed | Check Orders and payment records |
| Wrong amount or phone | Customer submitted incorrect claim | Reject and ask the customer to submit a valid reference if appropriate |

## 11. Best Practices

- Cross-check receipt code, amount, phone number, and transaction date.
- Never approve on receipt text alone.
- Record concise, factual merchant evidence.
- Avoid exposing full sensitive phone or transaction details in external reports.

## 12. Known Limitations

- The application does not automatically query merchant M-Pesa records from this page.
- A manual review is not the same as an STK callback reconciliation.
- The module only lists records with `status=awaiting_manual_verification`.
