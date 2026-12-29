# Inventory

## 1. Overview

Inventory manages available stock, low-stock thresholds, and stock movement history. The inventory table is authoritative for stock adjustments and is synchronized to each product's stock value by database logic.

## 2. Access and Navigation

- **Module:** Inventory
- **Route:** `/admin/inventory`
- **Navigation:** Admin Dashboard → **Inventory**
- **Permission:** Active administrator.

## 3. Interface Overview

- Summary cards: total products, total units, low stock, out of stock, sufficient stock.
- Tabs: Overview, All Stock, Low Stock, Out of Stock, Inventory History.
- Search, category, status, and sort controls.
- 10-row pagination.
- Stock adjustment form.
- Movement history table.

## 4. Features and Capabilities

- View stock distribution.
- Search product or SKU.
- Filter category and stock status.
- Sort quantity or update date.
- Add, remove, or set stock.
- Update low-stock threshold.
- Review movement history.
- Record reason and optional reference number.

## 5. Step-by-Step User Guide

### Adjust stock

1. Open `/admin/inventory`.
2. Choose **Overview**, **All Stock**, **Low Stock**, or **Out of Stock**.
3. In Stock adjustment, select a product.
4. Choose Add, Remove, Adjust, or Update threshold.
5. Enter quantity or threshold.
6. Enter reason and optional reference.
7. Submit.

### Review history

1. Select **Inventory History**.
2. Review date, product, movement type, stock change, prior/new stock, and reference.

## 6. Available Actions

| Action | Result |
|---|---|
| Add stock | Adds units and records movement |
| Remove stock | Removes units subject to nonnegative stock rules |
| Adjust | Sets stock to a new quantity |
| Update threshold | Changes low-stock threshold |

## 7. Data and Integrations

- **Database:** `inventory`, `inventory_movements`, `inventory_reservations`, `products`.
- **API:** `GET/PATCH /api/admin/inventory`.
- **RPC:** `manual_inventory_adjust`, `update_inventory_threshold`.
- **Related modules:** Products, Orders, Analytics.

## 8. Status Definitions

- **In stock:** Stock greater than low-stock threshold.
- **Low stock:** Stock greater than zero and at or below threshold.
- **Out of stock:** Stock is zero or lower in a stock row.

## 9. Permissions and Security

- Active administrators can read and adjust inventory.
- RLS policies restrict inventory management to active administrators.
- The server validates positive/nonnegative quantities and required reasons.

## 10. Troubleshooting

| Issue | Cause | Solution |
|---|---|---|
| Cannot remove stock | Quantity exceeds available stock or negative result prohibited | Verify available units |
| Threshold update rejected | Threshold is not a nonnegative integer | Enter a valid integer |
| Product stock mismatch | Product stock should reflect inventory synchronization | Refresh and inspect inventory row |

## 11. Best Practices

- Include receipt or adjustment reference numbers.
- Explain operational reasons consistently.
- Review low and out-of-stock tabs before promotions.
- Do not compensate for order reservations manually unless investigating a discrepancy.

## 12. Known Limitations

- The page loads the entire inventory set and filters locally.
- No exported inventory report button exists on this page.
- Stock history is limited to 50 most recent movements in the API response.
