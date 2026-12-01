// Stock Jar wiring. One place decides which chain, contract and stocks the jar
// pages talk to, so the same pages run against a local Hardhat node during
// development and against Base mainnet once the contract is deployed there.
//
// Local mode is switched on only by NEXT_PUBLIC_JAR_CHAIN=local, which
// scripts/local-jar.cjs writes into .env.development.local. Production never
// sets it, so the live Gift a Share build is unchanged.

import { base, hardhat } from "wagmi/chains";
import { TRADEABLE } from "./tokens";

export const JAR_LOCAL = process.env.NEXT_PUBLIC_JAR_CHAIN === "local";
export const JAR_CHAIN = JAR_LOCAL ? hardhat : base;
export const JAR_ADDRESS = (process.env.NEXT_PUBLIC_JAR_ADDRESS ?? "") as `0x${string}` | "";
export const JAR_FROM_BLOCK = BigInt(process.env.NEXT_PUBLIC_JAR_FROM_BLOCK ?? "0");
export const DECIMALS = 8; // every Coinbase tokenized stock uses 8 decimals

export type JarStock = { ticker: string; label: string; address: `0x${string}`; market: boolean };

export const JAR_STOCKS: JarStock[] = JAR_LOCAL
  ? [{
      ticker: "AAPLc",
      label: "Apple (local test token)",
      address: (process.env.NEXT_PUBLIC_JAR_LOCAL_TOKEN ?? "0x") as `0x${string}`,
      market: false,
    }]
  : TRADEABLE;

export function stockByAddress(a: string): JarStock | undefined {
  return JAR_STOCKS.find((s) => s.address.toLowerCase() === a.toLowerCase());
}

export const STATE = ["Collecting", "Opened", "Refunding"] as const;

export const JAR_ABI = [
  { type: "function", name: "create", stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" }, { name: "recipient", type: "address" },
      { name: "unlockAt", type: "uint64" }, { name: "expiresAt", type: "uint64" },
      { name: "cap", type: "uint128" }, { name: "title", type: "string" },
    ],
    outputs: [{ name: "jarId", type: "uint256" }] },
  { type: "function", name: "contribute", stateMutability: "nonpayable",
    inputs: [{ name: "jarId", type: "uint256" }, { name: "amount", type: "uint128" }, { name: "note", type: "string" }],
    outputs: [] },
  { type: "function", name: "open", stateMutability: "nonpayable",
    inputs: [{ name: "jarId", type: "uint256" }], outputs: [] },
  { type: "function", name: "enableRefunds", stateMutability: "nonpayable",
    inputs: [{ name: "jarId", type: "uint256" }], outputs: [] },
  { type: "function", name: "refund", stateMutability: "nonpayable",
    inputs: [{ name: "jarId", type: "uint256" }, { name: "contributor", type: "address" }], outputs: [] },
  { type: "function", name: "jars", stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "token", type: "address" }, { name: "recipient", type: "address" },
      { name: "creator", type: "address" }, { name: "unlockAt", type: "uint64" },
      { name: "expiresAt", type: "uint64" }, { name: "cap", type: "uint128" },
      { name: "total", type: "uint128" }, { name: "state", type: "uint8" },
    ] },
  { type: "function", name: "shareOf", stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }, { name: "", type: "address" }],
    outputs: [{ type: "uint128" }] },
  { type: "function", name: "isEligible", stateMutability: "view",
    inputs: [{ name: "jarId", type: "uint256" }, { name: "account", type: "address" }],
    outputs: [{ type: "bool" }] },
  { type: "function", name: "jarCount", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "event", name: "JarCreated", inputs: [
      { name: "jarId", type: "uint256", indexed: true }, { name: "creator", type: "address", indexed: true },
      { name: "recipient", type: "address", indexed: true }, { name: "token", type: "address", indexed: false },
      { name: "unlockAt", type: "uint64", indexed: false }, { name: "expiresAt", type: "uint64", indexed: false },
      { name: "cap", type: "uint128", indexed: false }, { name: "title", type: "string", indexed: false },
    ] },
  { type: "event", name: "Contributed", inputs: [
      { name: "jarId", type: "uint256", indexed: true }, { name: "contributor", type: "address", indexed: true },
      { name: "amount", type: "uint128", indexed: false }, { name: "note", type: "string", indexed: false },
    ] },
  { type: "event", name: "JarOpened", inputs: [
      { name: "jarId", type: "uint256", indexed: true }, { name: "recipient", type: "address", indexed: true },
      { name: "amount", type: "uint128", indexed: false },
    ] },
  { type: "event", name: "RefundsEnabled", inputs: [
      { name: "jarId", type: "uint256", indexed: true }, { name: "reason", type: "string", indexed: false },
    ] },
  { type: "event", name: "Refunded", inputs: [
      { name: "jarId", type: "uint256", indexed: true }, { name: "contributor", type: "address", indexed: true },
      { name: "amount", type: "uint128", indexed: false },
    ] },
  { type: "error", name: "RecipientNotEligible", inputs: [] },
  { type: "error", name: "BadDates", inputs: [] },
  { type: "error", name: "ZeroAmount", inputs: [] },
  { type: "error", name: "CapExceeded", inputs: [{ name: "room", type: "uint128" }] },
  { type: "error", name: "TooLate", inputs: [] },
  { type: "error", name: "TooEarly", inputs: [{ name: "unlockAt", type: "uint64" }] },
  { type: "error", name: "Expired", inputs: [{ name: "expiresAt", type: "uint64" }] },
  { type: "error", name: "NotRecipient", inputs: [] },
  { type: "error", name: "NotCollecting", inputs: [] },
  { type: "error", name: "TokenPaused", inputs: [] },
  { type: "error", name: "StillEligible", inputs: [] },
  { type: "error", name: "NothingToRefund", inputs: [] },
  { type: "error", name: "TransferFailed", inputs: [] },
] as const;

/** Contract errors in words a guest at a birthday would understand. */
export const PLAIN_ERRORS: Record<string, string> = {
  RecipientNotEligible: "This person can't receive tokenized stocks (the stock's own rules say no), so the jar can't be made for them.",
  BadDates: "The opening date must be in the future and the last day after it.",
  ZeroAmount: "The amount must be above zero.",
  CapExceeded: "That would go over the jar's limit.",
  TooLate: "The jar has already reached its opening day, so it no longer takes new shares.",
  TooEarly: "Not yet. The jar opens on its date.",
  Expired: "The last day to open this jar has passed. Everyone can take their part back.",
  NotRecipient: "Only the person the jar is for can open it.",
  NotCollecting: "This jar is already opened or returning shares.",
  TokenPaused: "Transfers of this stock are paused right now by its issuer. Try again later, nothing is lost.",
  StillEligible: "The jar is still on track, so there is nothing to return yet.",
  NothingToRefund: "There is nothing of yours left in this jar.",
  TransferFailed: "The stock refused the transfer.",
};

export function plainError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  for (const k of Object.keys(PLAIN_ERRORS)) if (msg.includes(k)) return PLAIN_ERRORS[k];
  if (/User rejected|denied/i.test(msg)) return "You cancelled it in the wallet.";
  return msg.split("\n")[0];
}

export function short(a: string) {
  return a.slice(0, 6) + "…" + a.slice(-4);
}
