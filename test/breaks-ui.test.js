import test from 'node:test';
import assert from 'node:assert/strict';
import { breakSlotRows, breakSlots, buildBreakPayload, workstationBreaksHtml } from '../public/breaks-ui.js';

test('groups break inputs into two columns of three', () => {
  assert.deepEqual(breakSlotRows, [
    ['break1', 'break4'],
    ['break2', 'break5'],
    ['break3', 'break6']
  ]);
});

test('renders six numbered break inputs inside the matching workstation card', () => {
  const html = workstationBreaksHtml({
    position: 4,
    break1: '12:00',
    break2: '16:00',
    break3Start: '13:00',
    break3End: '13:15',
    break4Start: '14:00',
    break4End: '14:20',
    break5Start: '',
    break5End: '',
    break6Start: '18:10',
    break6End: '18:40'
  });
  assert.deepEqual(breakSlots, ['break1', 'break2', 'break3', 'break4', 'break5', 'break6']);
  assert.match(html, /class="workspace-breaks break-row" data-position="4"/);
  assert.equal((html.match(/<input/g) || []).length, 6);
  assert.ok(breakSlots.every(slot => html.includes(`data-slot="${slot}"`)));
  assert.match(html, /value="13:00-13:15"/);
  assert.match(html, /value="18:10-18:40"/);
});

test('builds a payload with two fixed lunches and four variable breaks', () => {
  const result = buildBreakPayload('2026-12-10', 4, {
    break1: '12:00',
    break2: '16:00',
    break3: '13:00-13:15',
    break4: '14:00–14:20',
    break5: '',
    break6: '18:10-18:40'
  });

  assert.deepEqual(result, {
    valid: true,
    invalidSlots: [],
    payload: {
      date: '2026-12-10', position: 4,
      break1: '12:00', break2: '16:00',
      break3Start: '13:00', break3End: '13:15',
      break4Start: '14:00', break4End: '14:20',
      break5Start: '', break5End: '',
      break6Start: '18:10', break6End: '18:40'
    }
  });
});

test('rejects invalid and reversed variable break ranges', () => {
  const result = buildBreakPayload('2026-12-10', 1, {
    break1: '12:00', break2: '',
    break3: '14:00-13:00', break4: 'bad', break5: '', break6: ''
  });
  assert.equal(result.valid, false);
  assert.deepEqual(result.invalidSlots, ['break3', 'break4']);
});
