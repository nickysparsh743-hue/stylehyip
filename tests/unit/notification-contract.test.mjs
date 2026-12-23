import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../../database/migrations/014_notification_reliability.sql', import.meta.url), 'utf8');
const api = await readFile(new URL('../../src/app/api/notifications/route.js', import.meta.url), 'utf8');
const shell = await readFile(new URL('../../src/components/layout/ClientShell.js', import.meta.url), 'utf8');
const center = await readFile(new URL('../../src/components/notifications/NotificationCenter.js', import.meta.url), 'utf8');
const page = await readFile(new URL('../../src/app/notifications/page.js', import.meta.url), 'utf8');

function functionBody(source, name) {
    const start = source.indexOf(`function public.${name}(`);
    assert.notEqual(start, -1, `${name} function exists`);
    const end = source.indexOf('\n$$;', start);
    assert.notEqual(end, -1, `${name} function has a complete body`);
    return source.slice(start, end);
}

test('order cancellation and expiry use the idempotent lifecycle trigger only', () => {
    const cancel = functionBody(migration, 'cancel_customer_order');
    const expire = functionBody(migration, 'expire_unpaid_orders');
    const handler = functionBody(migration, 'handle_order_notification_events');

    assert.doesNotMatch(cancel, /insert\s+into\s+public\.notifications/i);
    assert.doesNotMatch(expire, /insert\s+into\s+public\.notifications/i);
    assert.match(handler, /order_cancelled:'\|\|new\.id::text/);
    assert.match(handler, /order_expired:'\|\|new\.id::text/);
    assert.match(handler, /Automatically cancelled after seven unpaid days/);
    assert.match(handler, /admin_order_cancelled:'\|\|new\.id::text/);
});

test('notification API keeps listing and mutations scoped to the authenticated owner', () => {
    assert.match(api, /supabase\.auth\.getUser\(\)/);
    assert.match(api, /\.eq\('user_id', user\.id\)/);
    assert.match(api, /expires_at\.is\.null,expires_at\.gt\./);
    assert.match(api, /action === 'read'/);
    assert.match(api, /action === 'read_all'/);
    assert.match(api, /action === 'delete'/);
    assert.match(api, /action === 'clear_read'/);
});

test('authenticated layout mounts live notifications for admins and customers', () => {
    assert.match(shell, /import NotificationCenter from '@\/components\/notifications\/NotificationCenter'/);
    assert.match(shell, /<NotificationCenter\s*\/>/);
    assert.match(center, /postgres_changes/);
    assert.match(center, /setInterval\(\(\) => void load\(\), 30_000\)/);
    assert.match(center, /notifications:changed/);
    assert.match(page, /notifications:changed/);
    assert.match(center, /role === 'admin' \? '\/admin\/orders'/);
    assert.match(page, /role === 'admin' \? '\/admin\/orders'/);
    assert.match(page, /postgres_changes/);
});