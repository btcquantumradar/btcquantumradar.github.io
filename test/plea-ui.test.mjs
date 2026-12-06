import test from 'node:test';
import assert from 'node:assert/strict';
import { initPlea } from '../assets/js/plea.js';

test('loads the shared count, submits only on click and preserves the last confirmed total on error', async () => {
  let click;
  const pops = [];
  const button = { ownerDocument: { createElement: () => ({ setAttribute() {}, remove() {} }) },
    append: el => pops.push(el.textContent), addEventListener: (_, fn) => { click = fn; } };
  const number = {}, error = {};
  const panel = { dataset: { error: 'Retry' }, querySelector: key => ({ button, '[data-count]': number, '[role=status]': error })[key] };
  const calls = [];
  const request = async (url, opts) => {
    calls.push(opts.method);
    assert.equal(url, 'https://api.btcquantumradar.com/api/quantum-pleas');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.body, undefined);
    return { ok: calls.length < 3, json: async () => ({ count: calls.length + 999 }) };
  };
  await initPlea(panel, 'en', request);
  assert.equal(number.textContent, '1,000');
  click(); click();
  await new Promise(setImmediate);
  assert.equal(number.textContent, '1,001');
  click(); await new Promise(setImmediate);
  assert.deepEqual(calls, ['GET', 'POST', 'POST']);
  assert.equal(number.textContent, '1,001');
  assert.deepEqual(pops, ['+1']);
  assert.equal(error.textContent, 'Retry');
  assert.equal(button.disabled, false);
});
