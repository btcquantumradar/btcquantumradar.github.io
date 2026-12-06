import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkBnb } from '../assets/js/chains/bnb.js';

const address = `0x${'ab'.repeat(20)}`;
const rpcUrl = 'https://bsc-rpc.publicnode.com';

for (const [status, type, code, latest, pending] of [
  ['safe', 'eoa', '0x', 0, 0],
  ['mempool', 'eoa', '0x', 0, 1],
  ['exposed', 'eoa', '0x', 2, 2],
  ['exposed', 'eoa_7702', `0xef0100${'12'.repeat(20)}`, 1, 1],
  ['na', 'contract', '0x60806040', 1, 1],
]) {
  test(`bnb: ${type} ${status} uses only mainnet RPC`, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
      assert.equal(url, rpcUrl);
      assert.equal(init.method, 'POST');
      const { method, params: [account, tag] } = JSON.parse(init.body);
      assert.equal(account, address);
      const result = {
        eth_getCode: { latest: code },
        eth_getBalance: { latest: '0x14d1120d7b160000' }, // 1.5 BNB
        eth_getTransactionCount: { pending: `0x${pending}`, latest: `0x${latest}` },
      }[method][tag];
      assert.notEqual(result, undefined);
      return { ok: true, json: async () => ({ result }) };
    });
    const r = await checkBnb(address.toUpperCase());
    assert.equal(fetch.mock.callCount(), 4); // Also catches swallowed explorer failures.
    assert.equal(r.chain, 'bnb');
    assert.equal(r.chainLabel, 'BNB Smart Chain');
    assert.equal(r.address, address);
    assert.equal(r.valueUnit, 'BNB');
    assert.equal(r.valueAtRisk, 1.5);
    assert.equal(r.status, status);
    assert.equal(r.type, type);
    assert.equal(r.inMempool, status === 'mempool');
    assert.equal(r.onChain, status === 'exposed' || status === 'mempool');
    assert.equal(r.revealTime, null);
    assert.equal(r.revealHeight, null);
  });
}

test('CLI: explicit BNB prefixes route invalid addresses to the BNB checker', () => {
  const cli = fileURLToPath(new URL('../bin/check.mjs', import.meta.url));
  const results = JSON.parse(execFileSync(process.execPath, [cli, '--json', 'bnb:bad', 'BNB,bad']));
  for (const r of results) {
    assert.equal(r.chain, 'bnb');
    assert.equal(r.address, 'bad');
    assert.equal(r.status, 'error');
    assert.equal(r.error, 'invalid_address');
  }
});
