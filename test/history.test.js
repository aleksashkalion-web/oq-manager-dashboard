import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  isDateKey,
  moscowDateKey,
  saveDashboardSnapshot,
  saveDashboardSnapshotIfNotRegressed,
  loadDashboardSnapshot,
  listDashboardDates
} from '../src/history.js';

test('validates calendar date keys', () => {
  assert.equal(isDateKey('2026-11-28'), true);
  assert.equal(isDateKey('2026-02-30'), false);
  assert.equal(isDateKey('../2026-11-28'), false);
});

test('formats a date in the Moscow timezone', () => {
  assert.equal(moscowDateKey(new Date('2026-11-28T21:30:00Z')), '2026-11-29');
});

test('saves, loads and lists daily dashboard snapshots', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-history-'));
  try {
    const first = { generatedAt: '2026-11-27T20:59:50.000Z', totals: { counts: { O: 10, P: 2 } } };
    const second = { generatedAt: '2026-11-28T20:59:50.000Z', totals: { counts: { O: 12, P: 3 } } };
    await saveDashboardSnapshot(directory, '2026-11-27', first);
    await saveDashboardSnapshot(directory, '2026-11-28', second);

    assert.deepEqual(await loadDashboardSnapshot(directory, '2026-11-27'), first);
    assert.deepEqual(await listDashboardDates(directory), ['2026-11-28', '2026-11-27']);
    assert.equal(await loadDashboardSnapshot(directory, '2026-11-26'), null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('does not replace a non-empty day with a reset snapshot', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-history-'));
  try {
    const complete = { generatedAt: '2026-11-28T20:40:00.000Z', totals: { counts: { O: 85, P: 40 } } };
    const reset = { generatedAt: '2026-11-28T20:59:50.000Z', totals: { counts: { O: 0, P: 0 } } };
    await saveDashboardSnapshotIfNotRegressed(directory, '2026-11-28', complete);
    const result = await saveDashboardSnapshotIfNotRegressed(directory, '2026-11-28', reset);

    assert.equal(result.saved, false);
    assert.equal(result.reason, 'accepted-count-regressed');
    assert.deepEqual(await loadDashboardSnapshot(directory, '2026-11-28'), complete);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('allows totals to fall only by data belonging to newly disabled workstations', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-history-'));
  try {
    const complete = {
      totals: { counts: { O: 15, P: 0 } },
      workstations: [
        { position: 1, enabled: true, counts: { O: 10, P: 0 } },
        { position: 2, enabled: true, counts: { O: 5, P: 0 } }
      ]
    };
    const oneDisabled = {
      totals: { counts: { O: 5, P: 0 } },
      workstations: [
        { position: 1, enabled: false, counts: { O: 0, P: 0 } },
        { position: 2, enabled: true, counts: { O: 5, P: 0 } }
      ]
    };
    await saveDashboardSnapshotIfNotRegressed(directory, '2026-11-28', complete);
    const result = await saveDashboardSnapshotIfNotRegressed(directory, '2026-11-28', oneDisabled);

    assert.equal(result.saved, true);
    assert.deepEqual(await loadDashboardSnapshot(directory, '2026-11-28'), oneDisabled);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
