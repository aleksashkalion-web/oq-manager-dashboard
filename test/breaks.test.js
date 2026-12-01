import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadBreaks, saveWorkstationBreaks } from '../src/breaks.js';

test('stores two manually entered break times for each workstation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-breaks-'));
  const file = join(directory, 'breaks.json');
  try {
    const initial = await loadBreaks(file);
    assert.equal(initial.length, 9);
    assert.deepEqual(initial[3], { position: 4, break1: '', break2: '' });

    const saved = await saveWorkstationBreaks(file, { position: 4, break1: '12:30', break2: '16:45' });
    assert.deepEqual(saved[3], { position: 4, break1: '12:30', break2: '16:45' });
    assert.deepEqual((await loadBreaks(file))[3], saved[3]);
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8'))[3], saved[3]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('rejects invalid workstation numbers and time values', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-breaks-'));
  const file = join(directory, 'breaks.json');
  try {
    await assert.rejects(() => saveWorkstationBreaks(file, { position: 10, break1: '12:00', break2: '' }), /рабочего места/i);
    await assert.rejects(() => saveWorkstationBreaks(file, { position: 1, break1: '25:00', break2: '' }), /времени/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
