import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');

test('doubles compact break input height to twelve pixels', () => {
  assert.match(css, /@media \(min-width:700px\)[\s\S]*?\.break-row input\{height:12px/);
});
