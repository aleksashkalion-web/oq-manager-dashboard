import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSetCookie, makeFormBody } from '../src/oq-client.js';

test('keeps only cookie name and value from set-cookie headers', () => {
  assert.equal(parseSetCookie('PHPSESSID=abc123; Path=/; HttpOnly; Secure'), 'PHPSESSID=abc123');
});

test('encodes form values safely', () => {
  assert.equal(makeFormBody({ ajax: 'y', oq_pass: 'a&b c' }), 'ajax=y&oq_pass=a%26b+c');
});
