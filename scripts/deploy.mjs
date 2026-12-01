import { createWalletClient, createPublicClient, http, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import fs from "node:fs";

const env = Object.fromEntries(
  fs.readFileSync(".env.deployer", "utf8").trim().split("\n").map((l) => l.split("="))
);
const account = privateKeyToAccount(env.DEPLOYER_PK);
const artifact = JSON.parse(
  fs.readFileSync("artifacts/contracts/StockGift.sol/StockGift.json", "utf8")
);

const pub = createPublicClient({ chain: base, transport: http() });
const wallet = createWalletClient({ account, chain: base, transport: http() });

const before = await pub.getBalance({ address: account.address });
console.log("деплойщик:", account.address, "|", formatEther(before), "ETH");

const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode });
console.log("транзакция:", hash);

const receipt = await pub.waitForTransactionReceipt({ hash });
const after = await pub.getBalance({ address: account.address });

console.log("статус:", receipt.status);
console.log("КОНТРАКТ:", receipt.contractAddress);
console.log("газ:", receipt.gasUsed.toString(), "| стоило:", formatEther(before - after), "ETH");
console.log("basescan: https://basescan.org/address/" + receipt.contractAddress);

fs.writeFileSync(
  "lib/stockGiftDeployment.json",
  JSON.stringify({ address: receipt.contractAddress, block: Number(receipt.blockNumber), abi: artifact.abi }, null, 2)
);
