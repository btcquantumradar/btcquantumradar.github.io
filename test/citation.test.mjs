import test from 'node:test';
import assert from 'node:assert/strict';
import { initCitation } from '../assets/js/citation.js';

for (const denied of [false, true]) test(`citation click, clipboard ${denied ? 'denied' : 'available'}`, async () => {
  let click, copied;
  const button = { hidden: true, dataset: { copied: '已复制' }, addEventListener: (_, cb) => { click = cb; } };
  const source = { hidden: true, textContent: 'BTC Quantum Radar — citation', focus() { this.focused = true; } };
  const status = { textContent: '' };
  const nodes = { '[data-citation]': button, '[data-citation-text]': source, '[data-copy-status]': status };
  initCitation({querySelector: key => nodes[key]}, () => ({ async writeText(text) {
    if (denied) throw new Error('Denied');
    copied = text;
  } }));
  assert.equal(button.hidden, false);
  await click();
  assert.equal(source.hidden, !denied);
  assert.equal(status.textContent, denied ? '' : button.dataset.copied);
  if (denied) assert.ok(source.focused);
  else assert.equal(copied, source.textContent);
});
