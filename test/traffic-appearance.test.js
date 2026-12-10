import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { trafficAppearance } from '../public/traffic.js';

test('marks only later hours of the current date as future', () => {
  assert.deepEqual(
    trafficAppearance({ hour: 15, count: 0 }, { selectedDate: '2026-12-09', todayDate: '2026-12-09', currentHour: 14 }),
    { bucketClass: 'traffic-future', barClass: 'traffic-future' }
  );
  assert.deepEqual(
    trafficAppearance({ hour: 14, count: 0 }, { selectedDate: '2026-12-09', todayDate: '2026-12-09', currentHour: 14 }),
    { bucketClass: '', barClass: 'traffic-zero' }
  );
  assert.deepEqual(
    trafficAppearance({ hour: 15, count: 0 }, { selectedDate: '2026-12-08', todayDate: '2026-12-09', currentHour: 14 }),
    { bucketClass: '', barClass: 'traffic-zero' }
  );
});

test('preserves traffic colors for elapsed hours', () => {
  assert.equal(trafficAppearance({ hour: 13, count: 0 }, { selectedDate: '2026-12-09', todayDate: '2026-12-09', currentHour: 14 }).barClass, 'traffic-zero');
  assert.equal(trafficAppearance({ hour: 13, count: 3 }, { selectedDate: '2026-12-09', todayDate: '2026-12-09', currentHour: 14 }).barClass, 'traffic-low');
  assert.equal(trafficAppearance({ hour: 13, count: 4 }, { selectedDate: '2026-12-09', todayDate: '2026-12-09', currentHour: 14 }).barClass, 'traffic-high');
});

test('renders future traffic hours with the standard gray color', async () => {
  const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.traffic-hour\.traffic-future[^}]+color:var\(--quiet\)/);
  assert.match(css, /\.traffic-bar\.traffic-future[^}]+background:var\(--quiet\)/);
});
