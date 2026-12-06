import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInput, csvInput } from '../assets/js/core/input.js';

const addr = '0x1111111111111111111111111111111111111111';
test('the same EVM address can be checked on both networks; bare addresses default to ETH', () => {
  assert.deepEqual(parseInput(`${addr}, bnb:${addr}\nbnb,${addr}`), [
    { chain: 'eth', address: addr }, { chain: 'bnb', address: addr },
  ]);
});
test('CSV import retains the network with or without an export header', () => {
  for (const csv of [`chain,address,unit\n"bnb","${addr}",BNB`, `bnb,${addr}`]) {
    assert.deepEqual(parseInput(csvInput(csv)), [{ chain: 'bnb', address: addr }]);
  }
});
