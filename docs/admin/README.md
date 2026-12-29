# Admin Dashboard Module Guide

## Introduction

The Stylehyip/BanjLuxe Admin Dashboard provides authenticated administrators with tools to manage customers, ecommerce operations, support, and public-site configuration.

This documentation describes the functionality that is implemented in the application. It does not represent planned or hypothetical features.

## Purpose

Use this guide to:

- Navigate to the correct administration module.
- Understand the purpose of each module.
- Follow verified workflows.
- Identify the data and integrations used by a module.
- Recognize permissions, security controls, and known limitations.

## Module Index

### 1. Customer Management

- [Customers](customers.md) — View and manage registered accounts.
- [Customer Requests](customer-requests.md) — Approve or decline account requests.
- [Customer Support Enquiries](customer-support-enquiries.md) — Assign, update, and reply to customer enquiries.
- [Help Center FAQs](help-center-faqs.md) — Create and publish help articles.
- [Support Email Templates](support-email-templates.md) — Configure support email content and delivery settings.
- [Invitations](invitations.md) — Resend or cancel activation invitations.
- [Administrators](administrators.md) — View administrators and remove administrator access.
- [Account Activity Logs](account-activity-logs.md) — Review administrator and account security actions.

### 2. Ecommerce Management

- [Products](products.md) — Create, edit, activate, and remove products.
- [Categories](categories.md) — Manage category records and category images.
- [Orders](orders.md) — Review and update orders and fulfilment states.
- [Analytics & Reports](analytics-and-reports.md) — Review ecommerce metrics and export report data.
- [Manual M-Pesa Review](manual-mpesa-review.md) — Review manually submitted M-Pesa references.
- [Inventory](inventory.md) — Manage available stock, thresholds, and stock movements.

### 3. Configuration and Optimization

- [Settings](settings.md) — Manage general, contact, social, homepage, About, SEO, legal, and shipping settings.
- [SEO Overview](seo-overview.md) — Review SEO completeness and content recommendations.

## Recommended Reading Order

1. Read [Customers](customers.md), [Administrators](administrators.md), and [Account Activity Logs](account-activity-logs.md) before making account changes.
2. Review [Products](products.md), [Categories](categories.md), and [Inventory](inventory.md) before changing catalog availability.
3. Read [Orders](orders.md) and [Manual M-Pesa Review](manual-mpesa-review.md) before reconciling payments.
4. Use [Settings](settings.md) and [SEO Overview](seo-overview.md) together for public-site configuration.
5. Use [Analytics & Reports](analytics-and-reports.md) after modules have accumulated verified transactional data.

## General Administrative Security Guidelines

- Use an active administrator account. Restricted, suspended, deleted, or inactive accounts cannot access administration functions.
- Never share passwords, M-Pesa PINs, Supabase keys, or service-role credentials.
- Verify M-Pesa receipts against merchant records before approval.
- Use account suspension or ban actions only after confirming the reason.
- Review Account Activity Logs after sensitive changes.
- Treat customer email addresses, phones, addresses, payment references, and order information as private.
- Do not delete records referenced by orders or inventory history unless the interface explicitly permits and no business dependency is at risk.

## Identifier and Reference Formats

- **Order IDs:** Database records use UUID IDs. Public-facing order references use `SIS-` followed by eight timestamp digits and four characters derived from a random UUID, for example `SIS-12345678-ABCD`.
- **Support enquiry references:** Support enquiries use `STY-` followed by a YYMMDD-style date and ten uppercase random characters, for example `STY-261229-ABC123DEF4`.
- **Customer invitation IDs:** Invitations use database UUIDs and have separate status, expiry, and resend/cancellation records.
- **Payment IDs:** Payment records use database UUIDs. M-Pesa receipts and checkout/merchant request IDs are separate reconciliation identifiers.

## Documentation Maintenance Guidelines

- Update module guides when a route, field, action, status, API, or authorization rule changes.
- Keep routes as relative application paths.
- Reconcile documentation against the actual page and API implementation.
- Mark integrations as unavailable or partially implemented rather than assuming they exist.
- Record migration requirements only when the database table or event tracking was actually inspected.

> **Application status:** This documentation was created as an investigation-only task. Existing application pages, components, APIs, database structures, and functionality were not modified.
