import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../../database/migrations/013_mpesa_reconciliation_and_manual_review.sql', import.meta.url), 'utf8');
const securityMigration = await readFile(new URL('../../database/migrations/015_secure_mpesa_verification.sql', import.meta.url), 'utf8');

function functionBody(name) {
    const start = migration.indexOf(`function public.${name}(`);
    assert.notEqual(start, -1, `${name} function exists`);
    const end = migration.indexOf('\n$$;', start);
    assert.notEqual(end, -1, `${name} function has a complete body`);
    return migration.slice(start, end);
}

test('payment initiation is serialized, server-only and refuses unresolved duplicates', () => {
    const body = functionBody('begin_mpesa_payment_attempt');
    assert.match(body, /auth\.role\(\).*service_role/s);
    assert.match(body, /for update/i);
    assert.match(body, /status in \('initiating','pending','no_response'\)/);
    assert.match(migration, /uq_payments_one_active_stk_per_order/);
});

test('settlement locks order/payment and requires stored checkout ID and explicit result', () => {
    const body = functionBody('complete_mpesa_payment_attempt');
    assert.match(body, /auth\.role\(\).*service_role/s);
    assert.match(body, /for update/i);
    assert.match(body, /p_result_code is null/);
    assert.match(body, /checkout_request_id is distinct from p_checkout_request_id/);
    assert.match(body, /p_amount is not null and p_amount <> payment_row\.amount/);
    assert.match(body, /result_number = 1037/);
    assert.match(body, /status = 'paid'.*status = 'confirmed'/s);
});

test('manual reference approval and rejection are audited and service-only', () => {
    const submit = functionBody('submit_manual_mpesa_reference');
    const review = functionBody('review_manual_mpesa_payment');
    assert.match(submit, /auth\.role\(\).*service_role/s);
    assert.match(submit, /awaiting_manual_verification/);
    assert.match(submit, /already been submitted/);
    assert.match(review, /auth\.role\(\).*service_role/s);
    assert.match(review, /p_admin_id/);
    assert.match(review, /manual_payment_approved/);
    assert.match(review, /manual_payment_rejected/);
    assert.match(review, /manual_reviewed_by/);
    assert.match(review, /payment_status = 'paid'/);
    assert.match(migration, /grant execute on function public\.review_manual_mpesa_payment\([^;]+ to service_role;/i);
});

test('migration retains RLS and enforces unique Safaricom IDs and references', () => {
    assert.match(migration, /alter table public\.payments enable row level security/i);
    assert.match(migration, /uq_payments_checkout_request_id/);
    assert.match(migration, /uq_payments_manual_reference/);
    assert.match(migration, /uq_payments_successful_receipt/);
    assert.doesNotMatch(migration, /disable row level security/i);
});

test('payment RLS denies direct customer reads and mutations', () => {
    assert.match(securityMigration, /drop policy if exists "Users can manage their own payments"/i);
    assert.match(securityMigration, /There are intentionally no authenticated payment-table policies/i);
    assert.doesNotMatch(securityMigration, /create policy .*payments/i);
    assert.doesNotMatch(securityMigration, /on public\.payments for (all|insert|update|delete)/i);
});

test('verified M-Pesa settlement requires exact order amount, receipt, and verification time', () => {
    assert.match(securityMigration, /new\.amount is distinct from expected_amount/i);
    assert.match(securityMigration, /new\.mpesa_receipt_number/i);
    assert.match(securityMigration, /new\.settlement_verified_at is null/i);
    assert.match(securityMigration, /before insert or update of status, amount, mpesa_receipt_number, settlement_verified_at/i);
});

test('manual receipt claims preserve unresolved STK attempts and require evidence for approval', () => {
    const normalizedMigration = securityMigration.toLowerCase();
    const submitStart = normalizedMigration.indexOf('function public.submit_manual_mpesa_reference(');
    const reviewStart = normalizedMigration.indexOf('function public.review_manual_mpesa_payment(');
    const submit = normalizedMigration.slice(submitStart, reviewStart);
    const review = normalizedMigration.slice(reviewStart);
    assert.match(submit, /awaiting_manual_verification/);
    assert.match(submit, /do not cancel or erase an unresolved stk attempt/i);
    assert.doesNotMatch(submit, /update public\.payments set status = 'cancelled'/i);
    assert.match(review, /length\(trim\(coalesce\(p_reason, ''\)\)\) < 20/);
    assert.match(review, /manual_reviewed_by = p_admin_id/);
    assert.match(review, /manual_reviewed_at = now\(\)/);
    assert.match(review, /manual_review_note = trim\(p_reason\)/);
});
