// Creates one jar on the live StockJar contract from the deployer wallet.
//   DRY=1 node scripts/create-jar.mjs   -> prints balance, the jar it would create and the fee
//   node scripts/create-jar.mjs         -> creates it, refuses if the fee is above MAX_USD
// Settings come from the environment: RECIPIENT (defaults to the recipient of
// jar 1), UNLOCK_UTC (ISO time), GRACE_HOURS, CAP_SHARES, TITLE.
import { createWalletClient, createPublicClient, http, formatEther, encodeFunctionData, parseEventLogs } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { publicActionsL2 } from "viem/op-stack";
import fs from "node:fs";

const RPC = process.env.RPC ?? "https://base-rpc.publicnode.com";
const MAX_USD = Number(process.env.MAX_USD ?? "0.2");
const JAR = "0xbc82dac198309c48adc90c8295c39a70781cf946";
const AAPLC = "0xb200000000000000000000C2e324d24d7eEcd1fb";

const env = Object.fromEntries(
  fs.readFileSync(".env.deployer", "utf8").trim().split("\n").map((l) => l.split("="))
);
const account = privateKeyToAccount(env.DEPLOYER_PK);
const { abi } = JSON.parse(fs.readFileSync("artifacts/contracts/StockJar.sol/StockJar.json", "utf8"));
const pub = createPublicClient({ chain: base, transport: http(RPC) }).extend(publicActionsL2());
const wallet = createWalletClient({ account, chain: base, transport: http(RPC) });

const jar1 = await pub.readContract({ address: JAR, abi, functionName: "jars", args: [1n] });
const recipient = process.env.RECIPIENT ?? jar1[1];
const unlockAt = BigInt(Math.floor(new Date(process.env.UNLOCK_UTC ?? "2026-12-03T20:00:00Z").getTime() / 1000));
const expiresAt = unlockAt + BigInt(Math.round(Number(process.env.GRACE_HOURS ?? "12") * 3600));
const cap = BigInt(Math.round(Number(process.env.CAP_SHARES ?? "1") * 1e8));
const title = process.env.TITLE ?? "Refund test, friends chip in";
const args = [AAPLC, recipient, unlockAt, expiresAt, cap, title];

const ethUsd = Number(
  (await fetch("https://li.quest/v1/token?chain=8453&token=0x0000000000000000000000000000000000000000").then((r) => r.json())).priceUSD
);
const data = encodeFunctionData({ abi, functionName: "create", args });
const balance = await pub.getBalance({ address: account.address });
const fee = await pub.estimateTotalFee({ account, to: JAR, data, chain: base });
const usd = Number(formatEther(fee)) * ethUsd;
await pub.simulateContract({ account, address: JAR, abi, functionName: "create", args });

console.log("creator  :", account.address);
console.log("recipient:", recipient);
console.log("opens    :", new Date(Number(unlockAt) * 1000).toISOString(), " last day ends:", new Date(Number(expiresAt) * 1000).toISOString());
console.log("cap      :", Number(cap) / 1e8, "AAPLc   title:", title);
console.log("balance  :", formatEther(balance), "ETH =", (Number(formatEther(balance)) * ethUsd).toFixed(4), "$");
console.log("fee      :", formatEther(fee), "ETH =", usd.toFixed(5), "$ (simulation passed)");

if (process.env.DRY) process.exit(0);
if (usd > MAX_USD) { console.error(`fee ${usd.toFixed(4)} $ is above ${MAX_USD} $, stopping`); process.exit(1); }
if (balance < fee * 2n) { console.error("balance is below twice the fee, stopping"); process.exit(1); }

const hash = await wallet.writeContract({ address: JAR, abi, functionName: "create", args });
console.log("tx       :", hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
const ev = parseEventLogs({ abi, logs: receipt.logs, eventName: "JarCreated" })[0];
console.log("status   :", receipt.status, " jarId:", ev?.args?.jarId?.toString());
