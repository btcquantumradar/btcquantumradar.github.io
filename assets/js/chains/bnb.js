import { checkEvm } from './evm.js';

const BSC_MAINNET = {
  chain: 'bnb',
  chainLabel: 'BNB Smart Chain',
  valueUnit: 'BNB',
  rpcUrl: 'https://bsc-rpc.publicnode.com',
  // No history provider configured: leave first-reveal time and height unknown.
};

export function checkBnb(input) {
  return checkEvm(input, BSC_MAINNET);
}
