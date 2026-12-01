// Deploys StockJar to Base mainnet from the deployer wallet in .env.deployer.
//   DRY=1 node scripts/deploy-jar.mjs   -> only prints balance and the full cost estimate
//   node scripts/deploy-jar.mjs         -> deploys, refuses if the estimate is above MAX_USD
import { createWalletClient, createPublicClient, http, formatEther, encodeDeployData } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { publicActionsL2 } from "viem/op-stack";
import fs from "node:fs";

const RPC = process.env.RPC ?? "https://base-rpc.publicnode.com";
const MAX_USD = Number(process.env.MAX_USD ?? "0.5");

const env = Object.fromEntries(
  fs.readFileSync(".env.deployer", "utf8").trim().split("\n").map((l) => l.split("="))
);
const account = privateKeyToAccount(env.DEPLOYER_PK);
const artifact = JSON.parse(fs.readFileSync("artifacts/contracts/StockJar.sol/StockJar.json", "utf8"));

const pub = createPublicClient({ chain: base, transport: http(RPC) }).extend(publicActionsL2());
const wallet = createWalletClient({ account, chain: base, transport: http(RPC) });

const ethUsd = Number(
  (await fetch("https://li.quest/v1/token?chain=8453&token=0x0000000000000000000000000000000000000000").then((r) => r.json())).priceUSD
);
const balance = await pub.getBalance({ address: account.address });
const data = encodeDeployData({ abi: artifact.abi, bytecode: artifact.bytecode });
const total = await pub.estimateTotalFee({ account, data, chain: base });
const usd = Number(formatEther(total)) * ethUsd;

console.log("deployer:", account.address);
console.log("balance :", formatEther(balance), "ETH =", (Number(formatEther(balance)) * ethUsd).toFixed(4), "$");
console.log("estimate:", formatEther(total), "ETH =", usd.toFixed(4), "$ (L2 gas + L1 data), ETH", ethUsd);

if (process.env.DRY) process.exit(0);
if (usd > MAX_USD) { console.error(`estimate ${usd.toFixed(4)} $ is above the ${MAX_USD} $ ceiling, stopping`); process.exit(1); }
if (balance < total * 2n) { console.error("balance is below twice the estimate, stopping"); process.exit(1); }

const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode });
console.log("tx      :", hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
const after = await pub.getBalance({ address: account.address });
console.log("status  :", receipt.status);
console.log("CONTRACT:", receipt.contractAddress);
console.log("block   :", receipt.blockNumber.toString());
console.log("cost    :", formatEther(balance - after), "ETH =", (Number(formatEther(balance - after)) * ethUsd).toFixed(4), "$");
console.log("basescan: https://basescan.org/address/" + receipt.contractAddress);

fs.writeFileSync(
  "lib/stockJarDeployment.json",
  JSON.stringify({ address: receipt.contractAddress, block: Number(receipt.blockNumber), tx: hash }, null, 2) + "\n"
);
