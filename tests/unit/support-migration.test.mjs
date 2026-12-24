import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../../database/migrations/016_customer_support.sql', import.meta.url), 'utf8');

test('support migration stores enquiries, private messages, FAQs and category templates', () => {
    for (const table of ['support_enquiries', 'support_enquiry_messages', 'support_submission_attempts', 'support_faq_entries', 'support_email_templates', 'support_email_settings']) {
        assert.match(migration, new RegExp(`create table if not exists public\\.${table}\\b`, 'i'));
        assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    }
    assert.match(migration, /reference_number text not null unique/i);
    assert.match(migration, /assigned_to uuid references public\.profiles\(id\)/i);
    assert.match(migration, /enquiry_id uuid not null references public\.support_enquiries\(id\) on delete cascade/i);
});

test('support migration restricts customer records and email settings to server/admin handling', () => {
    assert.match(migration, /create policy "Active admins manage support enquiries"[\s\S]*?public\.is_active_admin\(\)/i);
    assert.match(migration, /create policy "Active admins manage support messages"[\s\S]*?public\.is_active_admin\(\)/i);
    assert.match(migration, /create policy "Public can read active support FAQs"[\s\S]*?using \(is_active\)/i);
    assert.match(migration, /grant all on public\.support_enquiries[\s\S]*?to service_role/i);
    assert.doesNotMatch(migration, /grant .*support_enquiries.* to anon/i);
});

test('support rate limits are serialized and enforce five attempts per fifteen minutes', () => {
    assert.match(migration, /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(p_source_ip_hash, 0\)\)/i);
    assert.match(migration, /recent_attempts >= 5/i);
    assert.match(migration, /interval '15 minutes'/i);
    assert.match(migration, /grant execute on function public\.register_support_submission\(text\) to service_role/i);
});
