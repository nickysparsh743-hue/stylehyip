# Analytics & Reports

## 1. Overview

Analytics & Reports aggregates ecommerce performance for administrators. It combines order, payment, product, category, profile, inventory, and server-side event data into summary cards, charts, tables, and exports.

## 2. Access and Navigation

- **Module:** Analytics & Reports
- **Route:** `/admin/analytics`
- **Navigation:** Admin Dashboard → **Analytics & Reports**
- **Permission:** Active administrator.

## 3. Interface Overview

- Summary cards.
- Period and custom date controls.
- Category, product, payment method, and order status filters.
- Refresh and browser Print/PDF action.
- Tabs: Sales, Products, Customers, Payments, Inventory, Traffic.
- Recharts visualizations and export controls for supported report sections.

## 4. Features and Capabilities

- Revenue, order, customer, average order value, product units, successful payment, pending order, and conversion cards.
- Previous-period comparisons where enough historical data exists.
- Revenue and order trend charts.
- Category and product performance charts.
- Customer growth and highest-spending customer table.
- Payment distribution and M-Pesa statistics.
- Inventory distribution and low/out-of-stock lists.
- Tracking funnel only when event data exists.
- CSV and Excel exports for the currently selected report section.

## 5. Step-by-Step User Guide

1. Open `/admin/analytics`.
2. Select Today, Yesterday, 7/30/90 days, month, year, or custom dates.
3. Add category, product, payment method, or status filters if needed.
4. Select Refresh.
5. Switch tabs to review the required report.
6. Use CSV or Excel exports where an export control is shown.
7. Use PDF/Print to print or save the current page through the browser.

## 6. Available Actions

- Refresh.
- Change period and filters.
- Switch report tabs.
- Export selected report section as CSV or Excel.
- Print/save as PDF through browser print functionality.

## 7. Data and Integrations

- **Primary tables:** `orders`, `order_items`, `payments`, `profiles`, `products`, `categories`, `inventory`, and optional `analytics_events`.
- **API:** `GET /api/admin/analytics`, `POST /api/analytics` for event collection.
- **Libraries:** Recharts and Lucide React.
- **External tracking:** Google Analytics may also receive GA4 events when configured; it is separate from the first-party analytics-events table.

## 8. Metric Definitions

- **Revenue:** Sum of paid order totals that are paid and not cancelled/refunded.
- **Average Order Value:** Revenue divided by paid orders.
- **Products Sold:** Sum of paid order item quantities.
- **Successful Payments:** Payment records whose status is paid or successful.
- **Pending Orders:** Filtered current-period orders in pending/payment-processing states.
- **Customer count:** Registered customer profiles with no hardcoded visitor estimate.
- **Conversion:** Purchase events divided by page-view events, shown only when event data is available.

## 9. Permissions and Security

- The page and analytics API require active administrator access.
- The public event endpoint can insert only approved event names and server-safe fields.
- Analytics endpoints do not update business records.
- Event IDs and session IDs are not exposed as public analytics response fields beyond aggregated dashboard data.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Conversion unavailable | No first-party event data or migration not applied | Apply migration 017 and verify event collection |
| API returns 500 | Missing table, bad migration state, or database query issue | Apply schema migration and inspect server logs |
| API returns 401/403 | No active administrator session | Sign in with an active administrator account |
| No export rows | Current section has no records | Confirm filters and transaction data |
| Previous-period change missing | No prior-period data | Treat as unavailable rather than 0% |

## 11. Best Practices

- Use consistent timezone and date boundaries for comparisons.
- Verify that payment statuses are reconciled before financial interpretation.
- Do not infer real visitor counts from order activity.
- Apply the migration before relying on traffic and funnel results.
- Export a narrow date range for large datasets.

## 12. Known Limitations

- PDF is browser Print/PDF rather than a generated server PDF file.
- CSV/Excel availability depends on the selected tab and data rows.
- The optional `analytics_events` migration must exist in Supabase.
- Conversion can be misleading if event collection is incomplete or browser tracking is blocked.
- The dashboard depends on actual database records and does not fabricate traffic.
