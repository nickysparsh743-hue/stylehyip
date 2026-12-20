import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeLegalContent } from '../../src/lib/security/sanitize-legal-content.mjs';

test('legal content sanitization preserves safe formatting and removes XSS payloads', () => {
    const result = sanitizeLegalContent('<h2 onclick="alert(1)">Policy</h2><script>alert(2)</script><a href="javascript:alert(3)">bad</a><a href="https://example.com">safe</a>');
    assert.match(result, /<h2>Policy<\/h2>/);
    assert.doesNotMatch(result, /<script|onclick|javascript:/i);
    assert.match(result, /href="https:\/\/example\.com"/);
    assert.match(result, /rel="noopener noreferrer"/);
});
