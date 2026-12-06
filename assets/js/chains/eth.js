import { checkEvm } from './evm.js';

const ETHEREUM = {
  chain: 'eth',
  chainLabel: 'Ethereum',
  valueUnit: 'ETH',
  rpcUrl: 'https://ethereum-rpc.publicnode.com',
  explorer: 'https://eth.blockscout.com/api',
};

export function checkEth(input) {
  return checkEvm(input, ETHEREUM);
}
