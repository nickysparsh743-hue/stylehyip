import test from 'node:test';
import assert from 'node:assert/strict';
import { getPasswordIssues, isStrongPassword } from './password.js';

test('accepts a strong 12-character password', () => {
    assert.equal(isStrongPassword('Stylehyip2026'), true);
    assert.deepEqual(getPasswordIssues('Stylehyip2026'), []);
});

test('rejects passwords that are too short or miss character classes', () => {
    assert.equal(isStrongPassword('short'), false);
    assert.ok(getPasswordIssues('longenoughbutlowercase1').includes('Add an uppercase letter.'));
    assert.ok(getPasswordIssues('NOLOWERCASE123').includes('Add a lowercase letter.'));
    assert.ok(getPasswordIssues('NoNumberHere').includes('Add a number.'));
});

test('rejects passwords longer than 128 characters', () => {
    assert.ok(getPasswordIssues(`Stylehyip2026${'a'.repeat(120)}`).includes('Use no more than 128 characters.'));
});
