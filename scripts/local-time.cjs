// Moves the local Hardhat clock forward, to watch a jar reach its opening day
// or its last day without waiting. Local node only.
//   DAYS=8 npx hardhat run scripts/local-time.cjs --network localhost
const hre = require("hardhat");

async function main() {
  const days = Number(process.env.DAYS ?? "1");
  await hre.network.provider.send("evm_increaseTime", [Math.round(days * 86400)]);
  await hre.network.provider.send("evm_mine", []);
  const pub = await hre.viem.getPublicClient();
  const b = await pub.getBlock();
  console.log(`Clock moved ${days} day(s). Chain time is now ${new Date(Number(b.timestamp) * 1000).toISOString()}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
