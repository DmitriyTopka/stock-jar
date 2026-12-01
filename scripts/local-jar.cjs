// Sets up a local Stock Jar playground on a running Hardhat node:
//   npx hardhat node                      (in one terminal)
//   npx hardhat run scripts/local-jar.cjs --network localhost
// It puts a mock policy registry at the real B20 registry address, deploys a
// mock tokenized stock that behaves like AAPLc on Base (policy 5 blocklist),
// deploys StockJar, gives five test accounts 10 shares each, blocks a sixth
// account (to stand in for a sanctioned address), and writes the addresses to
// .env.development.local so `npm run dev` picks them up. Nothing leaves this
// machine.
const fs = require("fs");
const hre = require("hardhat");

const REGISTRY = "0x8453000000000000000000000000000000000002";
const ONE = 100000000n;

async function main() {
  const wallets = await hre.viem.getWalletClients();
  const pub = await hre.viem.getPublicClient();

  const tmp = await hre.viem.deployContract("MockPolicyRegistry");
  await hre.network.provider.send("hardhat_setCode", [REGISTRY, await pub.getCode({ address: tmp.address })]);
  const registry = await hre.viem.getContractAt("MockPolicyRegistry", REGISTRY);

  const token = await hre.viem.deployContract("MockB20");
  const jar = await hre.viem.deployContract("StockJar");
  const fromBlock = await pub.getBlockNumber();

  const people = wallets.slice(0, 5);
  for (const w of people) await token.write.mint([w.account.address, 10n * ONE]);
  const blocked = wallets[5].account.address;
  await registry.write.setBlocked([5n, blocked, true]);

  const env = [
    "# Written by scripts/local-jar.cjs. Local Hardhat only, safe to delete.",
    "NEXT_PUBLIC_JAR_CHAIN=local",
    `NEXT_PUBLIC_JAR_ADDRESS=${jar.address}`,
    `NEXT_PUBLIC_JAR_LOCAL_TOKEN=${token.address}`,
    `NEXT_PUBLIC_JAR_FROM_BLOCK=${fromBlock}`,
    `NEXT_PUBLIC_JAR_LOCAL_ACCOUNTS=${people.map((w) => w.account.address).join(",")}`,
    "",
  ].join("\n");
  fs.writeFileSync(".env.development.local", env);

  console.log("StockJar      ", jar.address);
  console.log("Mock AAPLc    ", token.address);
  console.log("Test accounts ", people.map((w) => w.account.address).join(" "));
  console.log("Blocked (acts as sanctioned)", blocked);
  console.log("Wrote .env.development.local, restart `npm run dev` to pick it up.");
}

main().catch((e) => { console.error(e); process.exit(1); });
