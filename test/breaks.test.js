import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadBreaks, saveWorkstationBreaks } from '../src/breaks.js';

test('stores two fixed lunches and four variable breaks for each workstation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-breaks-'));
  const file = join(directory, 'breaks.json');
  try {
    const initial = await loadBreaks(file, '2026-12-02');
    assert.equal(initial.length, 9);
    assert.deepEqual(initial[3], {
      position: 4,
      break1: '', break2: '',
      break3Start: '', break3End: '',
      break4Start: '', break4End: '',
      break5Start: '', break5End: '',
      break6Start: '', break6End: ''
    });

    const saved = await saveWorkstationBreaks(file, '2026-12-02', {
      position: 4,
      break1: '12:30', break2: '16:45',
      break3Start: '17:10', break3End: '17:35',
      break4Start: '18:00', break4End: '18:10',
      break5Start: '18:30', break5End: '18:45',
      break6Start: '19:00', break6End: '19:20'
    });
    assert.deepEqual(saved[3], {
      position: 4,
      break1: '12:30', break2: '16:45',
      break3Start: '17:10', break3End: '17:35',
      break4Start: '18:00', break4End: '18:10',
      break5Start: '18:30', break5End: '18:45',
      break6Start: '19:00', break6End: '19:20'
    });
    assert.deepEqual((await loadBreaks(file, '2026-12-02'))[3], saved[3]);
    assert.deepEqual((await loadBreaks(file, '2026-12-03'))[3], initial[3]);
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8'))['2026-12-02'][3], saved[3]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('rejects invalid workstation numbers and time values', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-breaks-'));
  const file = join(directory, 'breaks.json');
  try {
    await assert.rejects(() => saveWorkstationBreaks(file, '2026-12-02', { position: 10, break1: '12:00', break2: '' }), /рабочего места/i);
    await assert.rejects(() => saveWorkstationBreaks(file, '2026-12-02', { position: 1, break1: '25:00', break2: '' }), /времени/i);
    await assert.rejects(() => saveWorkstationBreaks(file, '2026-12-02', { position: 1, break1: '', break2: '', break3Start: '17:00', break3End: '' }), /начала и завершения/i);
    await assert.rejects(() => saveWorkstationBreaks(file, '2026-12-02', { position: 1, break1: '', break2: '', break3Start: '18:00', break3End: '17:00' }), /позже/i);
    await assert.rejects(() => saveWorkstationBreaks(file, '2026-12-02', { position: 1, break1: '', break2: '', break4Start: '17:00', break4End: '' }), /начала и завершения/i);
    await assert.rejects(() => saveWorkstationBreaks(file, '02.12.2026', { position: 1, break1: '12:00', break2: '' }), /даты/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
