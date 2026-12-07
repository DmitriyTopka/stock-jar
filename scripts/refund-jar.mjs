// Returns every part of an expired jar from the deployer wallet. The contract
// lets anyone call enableRefunds and refund; the stock only goes back to the
// person who put it in.
//   DRY=1 JAR_ID=4 node scripts/refund-jar.mjs  -> simulate only
//   JAR_ID=4 node scripts/refund-jar.mjs        -> send for real
import { createWalletClient, createPublicClient, http, formatEther, parseAbiItem } from "viem";
import { base } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import fs from "node:fs";

const RPC = process.env.RPC ?? "https://base-rpc.publicnode.com";
const JAR = "0xbc82dac198309c48adc90c8295c39a70781cf946";
const FROM_BLOCK = 64640759n;
const id = BigInt(process.env.JAR_ID ?? "0");
if (!id) { console.error("set JAR_ID"); process.exit(1); }

const env = Object.fromEntries(fs.readFileSync(".env.deployer", "utf8").trim().split("\n").map((l) => l.split("=")));
const account = privateKeyToAccount(env.DEPLOYER_PK);
const { abi } = JSON.parse(fs.readFileSync("artifacts/contracts/StockJar.sol/StockJar.json", "utf8"));
const pub = createPublicClient({ chain: base, transport: http(RPC) });
const wallet = createWalletClient({ account, chain: base, transport: http(RPC) });

// Public RPCs cap the block range of one log query, so read it in slices.
const ev = parseAbiItem("event Contributed(uint256 indexed jarId, address indexed contributor, uint128 amount, string note)");
const head = await pub.getBlockNumber();
const logs = [];
for (let from = FROM_BLOCK; from <= head; from += 10000n) {
  const to = from + 9999n > head ? head : from + 9999n;
  logs.push(...(await pub.getLogs({ address: JAR, event: ev, args: { jarId: id }, fromBlock: from, toBlock: to })));
}
const people = [...new Set(logs.map((l) => l.args.contributor))];
console.log("jar", id.toString(), "contributors:", people.length ? people.join(", ") : "none");

async function send(functionName, args) {
  const { request } = await pub.simulateContract({ account, address: JAR, abi, functionName, args });
  const gas = await pub.estimateContractGas({ account, address: JAR, abi, functionName, args });
  const price = await pub.getGasPrice();
  console.log(functionName, args.map(String).join(" "), "simulation passed, fee about", formatEther(gas * price), "ETH");
  if (process.env.DRY) return;
  const hash = await wallet.writeContract(request);
  const r = await pub.waitForTransactionReceipt({ hash });
  console.log("  tx", hash, r.status);
}

await send("enableRefunds", [id]);
for (const p of people) {
  if ((await pub.readContract({ address: JAR, abi, functionName: "shareOf", args: [id, p] })) > 0n) await send("refund", [id, p]);
}
