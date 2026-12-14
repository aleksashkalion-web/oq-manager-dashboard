import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { workstationTotalMetric } from '../public/workstation-ui.js';

const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');

test('renders workstation total in count, service, label, duration order', () => {
  const html = workstationTotalMetric('O', 12, '03 ч. 25 мин.');
  assert.match(html, /metric-o-total/);
  assert.ok(html.indexOf('>12<') < html.indexOf('>O<'));
  assert.ok(html.indexOf('>O<') < html.indexOf('>Всего<'));
  assert.ok(html.indexOf('>Всего<') < html.indexOf('>03 ч. 25 мин.<'));
});

test('renders the same single-line format for P totals', () => {
  const html = workstationTotalMetric('P', 4, '01 ч. 08 мин.');
  assert.match(html, /metric-p-total/);
  assert.match(html, /metric-total-line/);
  assert.match(html, />4<.*>P<.*>Всего<.*>01 ч\. 08 мин\.</s);
});

test('prevents total metric items from shrinking into each other', () => {
  assert.match(css, /\.metric-total-line>\*\{flex:none\}/);
  assert.match(css, /\.metrics-extended \.metric-total\{[^}]*overflow:hidden/);
});

test('uses the same font sizes for totals and average metrics', () => {
  assert.match(css, /\.metric-total-line strong[^}]*font-size:var\(--metric-value-font-size\)/);
  assert.match(css, /\.metric-total-duration\{[^}]*font-size:var\(--metric-value-font-size\)/);
  assert.match(css, /\.metrics-extended \.average \.metric-line span\{font-size:var\(--metric-value-font-size\)\}/);
  assert.match(css, /\.metric-total-label\{[^}]*font-size:var\(--metric-label-font-size\)/);
  assert.match(css, /\.metrics-extended \.average \.average-short\{[^}]*font-size:var\(--metric-label-font-size\)/);
});

test('makes total metric tiles half-height in compact dashboard layouts', () => {
  assert.match(css, /@media \(min-width:700px\)\{[^}]*\.metrics-extended \.metric-total\{height:20px;align-self:end/);
  assert.match(css, /@media \(min-width:700px\) and \(max-height:520px\)\{[^}]*\.metrics-extended \.metric-total\{height:7px/);
});
