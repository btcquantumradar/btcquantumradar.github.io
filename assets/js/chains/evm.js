import { isEthAddress } from '../core/address.js';
import { rpc, getJson } from '../util/http.js';
import { RISK } from '../core/explain.js';
import { makeResult, errorResult } from '../core/result.js';

/**
 * First outgoing transaction for an account — the moment its public key
 * entered the chain. Ascending order means the earliest rows come first; the
 * window is capped at 100 because an address with hundreds of inbound
 * transfers before its first send is rare. Returning null is honest: the table
 * then shows no duration rather than a wrong one.
 */
async function firstOutgoing(address, explorer) {
  const url = `${explorer}?module=account&action=txlist&address=${address}&sort=asc&page=1&offset=100`;
  const data = await getJson(url);
  const rows = Array.isArray(data?.result) ? data.result : [];
  const tx = rows.find((t) => String(t.from || '').toLowerCase() === address);
  if (!tx) return null;
  return { time: Number(tx.timeStamp) || null, height: Number(tx.blockNumber) || null };
}

/** EIP-7702 delegation designator: 0xef0100 || 20-byte delegate address. */
function classifyCode(code) {
  if (!code || code === '0x') return 'eoa';
  if (code.startsWith('0xef0100') && code.length === 2 + 6 + 40) return 'eoa_7702';
  return 'contract';
}

function weiToNative(hex) {
  const wei = BigInt(hex);
  const whole = wei / 10n ** 18n;
  const frac = wei % 10n ** 18n;
  if (frac === 0n) return Number(whole);
  return Number(whole) + Number(frac) / 1e18;
}

/**
 * @param {string} input
 * @param {{chain: string, chainLabel: string, valueUnit: string, rpcUrl: string, explorer?: string}} network
 * @returns {Promise<import('../core/result.js').CheckResult>}
 */
export async function checkEvm(input, { chain, chainLabel, valueUnit, rpcUrl, explorer }) {
  const address = String(input).trim().toLowerCase();

  if (!isEthAddress(address)) {
    return errorResult(chain, chainLabel, address, 'invalid_address');
  }

  const [code, noncePendingHex, nonceLatestHex, balanceHex] = await Promise.all([
    rpc(rpcUrl, 'eth_getCode', [address, 'latest']),
    rpc(rpcUrl, 'eth_getTransactionCount', [address, 'pending']),
    rpc(rpcUrl, 'eth_getTransactionCount', [address, 'latest']),
    rpc(rpcUrl, 'eth_getBalance', [address, 'latest']),
  ]);

  const type = classifyCode(code);
  const noncePending = parseInt(noncePendingHex, 16);
  const nonceLatest = parseInt(nonceLatestHex, 16);

  let status;
  let inMempool = false;
  let onChain = false;

  if (type === 'contract') {
    status = RISK.NA;
  } else if (noncePending > 0 && nonceLatest === 0) {
    // A transaction is sitting in the mempool: the key is broadcast already.
    status = RISK.MEMPOOL;
    inMempool = true;
    onChain = true;
  } else if (nonceLatest > 0) {
    status = RISK.EXPOSED;
    onChain = true;
  } else {
    status = RISK.SAFE;
  }

  const result = makeResult({
    chain,
    chainLabel,
    address,
    type,
    status,
    valueAtRisk: weiToNative(balanceHex),
    valueUnit,
    onChain,
    inMempool,
    structural: false,
  });

  if (type === 'eoa' || type === 'eoa_7702') {
    result.notes.push({ code: 'eth_nonce', vars: { n: noncePending } });
  }

  // How long has the key been public? Answered only for accounts that have
  // already sent, and best-effort: the verdict does not depend on it.
  if (explorer && nonceLatest > 0) {
    try {
      const first = await firstOutgoing(address, explorer);
      if (first) {
        result.revealHeight = first.height;
        result.revealTime = first.time;
      }
    } catch {
      result.notes.push({ code: 'history_failed' });
    }
  }

  if (type === 'eoa_7702') {
    result.notes.push({ code: 'eth_7702' });
  }
  if (type === 'contract') {
    result.notes.push({ code: 'eth_contract' });
    result.notes.push({ code: 'eth_contract_nonce' });
  }
  if (inMempool) {
    result.notes.unshift({ code: 'mempool' });
  }

  return result;
}
