import { detectChain } from './address.js';

const aliases = new Map(Object.entries({ btc: 'btc', bitcoin: 'btc', eth: 'eth', ethereum: 'eth', bnb: 'bnb', bsc: 'bnb', sol: 'sol', solana: 'sol' }));
const hint = s => aliases.get(s.trim().toLowerCase());

export function parseInput(text) {
  const seen = new Set(), entries = [];
  for (const line of text.split(/\r?\n/)) {
    const fields = line.split('#')[0].split(',').map(x => x.trim());
    for (let i = 0; i < fields.length; i++) {
      let address = fields[i], chain;
      if (hint(address) && fields[i + 1]) {
        chain = hint(address);
        address = fields[++i];
      } else {
        const colon = address.indexOf(':');
        if (colon >= 0 && (chain = hint(address.slice(0, colon)))) address = address.slice(colon + 1).trim();
      }
      if (!address) continue;
      chain ||= detectChain(address);
      const key = `${chain}:${address}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({ chain, address });
    }
  }
  return entries;
}

// Read address-only files and the chain,address columns of a results export.
export function csvInput(text) {
  const rows = text.trim().split(/\r?\n/).map(line => line.split(',').map(x => x.trim().replace(/^"|"$/g, '')));
  const header = rows[0].map(s => s.toLowerCase());
  const addr = header.indexOf('address'), chain = header.indexOf('chain');
  if (addr === -1) return rows.map(row => hint(row[0]) && row[1] ? `${row[0]}:${row[1]}` : row[0]).join('\n');
  return rows.slice(1).filter(row => row[addr]).map(row => row[chain] ? `${row[chain]}:${row[addr]}` : row[addr]).join('\n');
}
