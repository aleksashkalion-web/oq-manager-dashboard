import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
const index = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('places compact break inputs in workstation cards without a sidebar tile', () => {
  assert.match(css, /\.workspace-breaks\{[^}]*grid-template-columns:repeat\(6/);
  assert.match(css, /@media \(min-width:700px\) and \(max-height:520px\)\{\.workspace-breaks\{height:6px/);
  assert.match(css, /\.workspace-breaks input\{height:6px/);
  assert.doesNotMatch(index, /class="breaks-section"|id="breaks-list"/);
});
