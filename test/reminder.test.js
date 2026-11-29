import test from 'node:test';
import assert from 'node:assert/strict';

await import('../operator-reminder-extension/core.js');
const { elapsedSeconds, shouldNotify } = globalThis.OqReminderCore;

const now = new Date('2026-11-28T18:02:00Z');

test('notifies when a ticket has been in work for exactly two minutes', () => {
  const ticket = { ID: 10, TimeStart: '2026-11-28 21:00:00', Status: 'process' };
  assert.equal(elapsedSeconds(ticket.TimeStart, now, 180), 120);
  assert.equal(shouldNotify(ticket, now, new Set(), 180), true);
});

test('does not notify before two minutes or twice for the same ticket', () => {
  const ticket = { ID: 11, TimeStart: '2026-11-28 21:00:01', Status: 'process' };
  assert.equal(shouldNotify(ticket, now, new Set(), 180), false);
  assert.equal(shouldNotify({ ...ticket, TimeStart: '2026-11-28 20:55:00' }, now, new Set(['11']), 180), false);
});

test('does not notify closed tickets or invalid start times', () => {
  assert.equal(shouldNotify({ ID: 12, TimeStart: '2026-11-28 20:00:00', Status: 'closed' }, now, new Set(), 180), false);
  assert.equal(shouldNotify({ ID: 13, TimeStart: '0000-00-00 00:00:00', Status: 'process' }, now, new Set(), 180), false);
});
