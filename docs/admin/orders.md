# Orders

## 1. Overview

Orders provides the administrator view of customer orders, order items, payment attempts, status, customer identity, and audit information. It supports filtering, status updates, and manual cash/bank payment confirmation.

## 2. Access and Navigation

- **Module:** Orders
- **Route:** `/admin/orders`
- **Navigation:** Admin Dashboard → **Orders**
- **Permission:** Active administrator.

## 3. Interface Overview

- Status summary cards.
- Search field and filters for order status, payment status, payment method, date range, and sort.
- Order table with reference, customer, item count, total, statuses, and actions.
- 10-order pagination.
- Right-side order details drawer showing customer, items, payment attempts, and audit data.
- Fulfilment buttons.

## 4. Features and Capabilities

- Search by order reference, customer name, email, or phone.
- Filter by order status, payment status, payment method, and dates.
- Sort by newest, oldest, highest, or lowest amount.
- Review item and payment details.
- Change processing, shipped, delivered, cancelled, or refunded states.
- Confirm manual cash or bank payments.
- Release stock when an order is cancelled.

## 5. Step-by-Step User Guide

### Find an order

1. Open `/admin/orders`.
2. Enter search terms or filters.
3. Select **Apply filters**.
4. Use pagination as needed.

### Update fulfilment

1. Select **Details**.
2. Choose Processing, Shipped, or Delivered in the details drawer.
3. Confirm the status prompt.

### Confirm a cash or bank payment

1. Locate an unpaid order.
2. Select the manual payment action.
3. Enter the received amount.
4. Choose `cash`, `bank_transfer`, or a supported bank method prompt.
5. Enter optional receipt/reference and note.

### Review M-Pesa receipts

Use **Manual M-Pesa Review** for receipts awaiting verification instead of the cash/bank manual payment action.

## 6. Available Actions

| Action | Requirement | Result |
|---|---|---|
| Processing/Shipped/Delivered | Valid order | Updates order lifecycle and activity |
| Cancelled | Confirmation | Releases reserved stock and updates order |
| Refunded | Confirmation | Sets order/payment refunded states |
| Manual payment | Cash or bank, positive amount | Calls server RPC to confirm payment |
| Details | No special action | Opens complete customer/item/payment/audit view |

## 7. Data and Integrations

- **Database:** `orders`, `order_items`, `payments`, `order_activity`, `inventory_reservations`, `inventory_movements`.
- **API:** `GET/PATCH /api/admin/orders`.
- **External integration:** M-Pesa state is visible but manual M-Pesa confirmation belongs in the separate review module.
- **Related modules:** Manual M-Pesa Review, Inventory, Customer Orders.

## 8. Status Definitions

Common order statuses include pending_payment, pending, confirmed, processing, shipped, delivered, cancelled, and refunded. Payment statuses include unpaid, pending, paid, failed, partially_paid, awaiting_manual_verification, and refunded, subject to migration constraints.

Cancellation releases stock. Refund action updates refunded order/payment states. A paid order should not be treated as unpaid merely because a different payment attempt exists.

## 9. Order and Inquiry Identifier Formats

Order references are generated at checkout as `SIS-` plus eight timestamp digits and four random UUID characters. The UUID `id` remains the database and route identifier. Support enquiries use separate `STY-YYMMDD-10CHARACTERS` references.

## 10. Permissions and Security

- Active administrator authorization is required.
- Server RPCs enforce business rules for stock and manual payments.
- M-Pesa receipts must not be confirmed through the cash/bank action.
- Users own their order records under RLS; administrators receive elevated access.

## 11. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Status update rejected | Invalid transition or payment state | Refresh and verify current status |
| Stock not restored | Cancellation RPC failed | Check order activity and Inventory history |
| Payment method rejected | M-Pesa receipt used in manual-payment field | Use Manual M-Pesa Review |
| Customer email missing | Order belongs to guest or account lookup failed | Review stored customer name/phone and address |

## 12. Known Limitations

- Manual payment prompts are browser prompts rather than a dedicated form.
- No bulk status update or bulk export is implemented on the orders page.
- Cancellation/refund transition rules should be revalidated against current database RPC constraints.
