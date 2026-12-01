import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadWorkstationStates, saveWorkstationState } from '../src/workstations.js';

test('stores whether each of nine workstations is enabled', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-workstations-'));
  const file = join(directory, 'workstations.json');
  try {
    const defaults = await loadWorkstationStates(file);
    assert.equal(defaults.length, 9);
    assert.ok(defaults.every(item => item.enabled === true));

    const saved = await saveWorkstationState(file, { position: 4, enabled: false });
    assert.deepEqual(saved[3], { position: 4, enabled: false });
    assert.deepEqual((await loadWorkstationStates(file))[3], { position: 4, enabled: false });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('rejects invalid workstation state values', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oq-workstations-'));
  const file = join(directory, 'workstations.json');
  try {
    await assert.rejects(() => saveWorkstationState(file, { position: 0, enabled: false }), /рабочего места/i);
    await assert.rejects(() => saveWorkstationState(file, { position: 1, enabled: 'false' }), /включено/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
