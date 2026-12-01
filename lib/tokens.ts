// Coinbase Tokenized Stocks on Base (B20 native precompiles).
// Addresses from docs.base.org/base-chain/specs/reference/b20/tokenized-stocks-on-base,
// cross-checked against base.org/stocks.
//
// `market` is not a guess. On 03.09.2026 every ticker below was asked for a real
// swap route (ETH in, $5 and $15, 1% and 3% slippage). Four answered with a
// quote; the other nine answered "No available quotes for the requested
// transfer". Coinbase has issued all thirteen - only four have a market so far.
// We show all of them and let the shelf tell the truth, rather than offering a
// buy button that cannot work.

export type Stock = {
  ticker: string;
  label: string;
  address: `0x${string}`;
  market: boolean;
};

export const STOCKS: Stock[] = [
  { ticker: "AAPLc",  label: "Apple",      address: "0xb200000000000000000000C2e324d24d7eEcd1fb", market: true },
  { ticker: "NVDAc",  label: "Nvidia",     address: "0xb20000000000000000000078ee7ce2fE4908108C", market: true },
  { ticker: "GOOGLc", label: "Alphabet",   address: "0xb2000000000000000000002D0BA3164cc74f58B7", market: true },
  { ticker: "METAc",  label: "Meta",       address: "0xb2000000000000000000008bC8786B856E61707C", market: true },
  { ticker: "TSLAc",  label: "Tesla",      address: "0xb2000000000000000000001e800a7f5189430cD0", market: false },
  { ticker: "MSFTc",  label: "Microsoft",  address: "0xB200000000000000000000Ab99cFa739E253872B", market: false },
  { ticker: "AMZNc",  label: "Amazon",     address: "0xb200000000000000000000d9192b6B456483C2E8", market: false },
  { ticker: "COINc",  label: "Coinbase",   address: "0xb200000000000000000000c85a31389D71F3ecfb", market: false },
  { ticker: "MSTRc",  label: "Strategy",   address: "0xb2000000000000000000004884b426556b92883d", market: false },
  { ticker: "CRCLc",  label: "Circle",     address: "0xB20000000000000000000019f6E7C675b73C2e4D", market: false },
  { ticker: "SPCXc",  label: "SpaceX",     address: "0xb2000000000000000000007b9fcbd005511aCBd5", market: false },
  { ticker: "INTCc",  label: "Intel",      address: "0xB2000000000000000000004AFF16039bA04bdFBc", market: false },
  { ticker: "SNDKc",  label: "SanDisk",    address: "0xb200000000000000000000397293Cb8cda9a10c5", market: false },
];

export const TRADEABLE = STOCKS.filter((s) => s.market);

export const BASE_CHAIN_ID = 8453;
export const NATIVE_ETH = "0x0000000000000000000000000000000000000000";
export const B20_REGISTRY = "0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD";

export function stockByTicker(t: string) {
  return STOCKS.find((s) => s.ticker.toLowerCase() === t.toLowerCase());
}
