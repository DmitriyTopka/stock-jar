const { expect } = require("chai");
const hre = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox-viem/network-helpers");
const { keccak256, encodePacked } = require("viem");

const SECRET = "0x" + "a1".repeat(32);
const ID = keccak256(encodePacked(["bytes32"], [SECRET]));
const AMOUNT = 500000000n; // 5.00000000 with 8 decimals
const DAY = 24 * 60 * 60;

async function deployed() {
  const [giver, recipient, stranger] = await hre.viem.getWalletClients();
  const token = await hre.viem.deployContract("MockERC20");
  const gift = await hre.viem.deployContract("StockGift");
  await token.write.mint([giver.account.address, AMOUNT * 10n]);
  await token.write.approve([gift.address, AMOUNT * 10n], { account: giver.account });
  return { gift, token, giver, recipient, stranger };
}

async function unlockAt(secondsFromNow) {
  return BigInt((await time.latest()) + secondsFromNow);
}

describe("StockGift", function () {
  it("moves the tokens into escrow when a gift is created", async function () {
    const { gift, token, giver } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(DAY)], { account: giver.account });

    expect(await token.read.balanceOf([gift.address])).to.equal(AMOUNT);
    const stored = await gift.read.gifts([ID]);
    expect(stored[1].toLowerCase()).to.equal(giver.account.address.toLowerCase()); // giver
    expect(stored[2]).to.equal(AMOUNT);
    expect(stored[4]).to.equal(false); // claimed
  });

  it("refuses to claim before the unlock time", async function () {
    const { gift, token, giver, recipient } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(DAY)], { account: giver.account });

    await expect(
      gift.write.claim([SECRET], { account: recipient.account })
    ).to.be.rejectedWith("StillLocked");
  });

  it("pays the claimer once the lock expires", async function () {
    const { gift, token, giver, recipient } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(DAY)], { account: giver.account });
    await time.increase(DAY + 1);

    await gift.write.claim([SECRET], { account: recipient.account });

    expect(await token.read.balanceOf([recipient.account.address])).to.equal(AMOUNT);
    expect(await token.read.balanceOf([gift.address])).to.equal(0n);
  });

  it("cannot be claimed twice", async function () {
    const { gift, token, giver, recipient } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(0)], { account: giver.account });
    await time.increase(2);
    await gift.write.claim([SECRET], { account: recipient.account });

    await expect(
      gift.write.claim([SECRET], { account: recipient.account })
    ).to.be.rejectedWith("AlreadyClaimed");
  });

  it("rejects a wrong secret", async function () {
    const { gift, token, giver, recipient } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(0)], { account: giver.account });
    await time.increase(2);

    await expect(
      gift.write.claim(["0x" + "b2".repeat(32)], { account: recipient.account })
    ).to.be.rejectedWith("GiftMissing");
  });

  it("lets the giver take back an unclaimed gift, but only after the delay", async function () {
    const { gift, token, giver } = await loadFixture(deployed);
    const unlock = await unlockAt(DAY);
    await gift.write.create([ID, token.address, AMOUNT, unlock], { account: giver.account });
    await time.increase(DAY + 1);

    await expect(gift.write.reclaim([ID], { account: giver.account })).to.be.rejectedWith("TooEarlyToReclaim");

    await time.increase(30 * DAY);
    const before = await token.read.balanceOf([giver.account.address]);
    await gift.write.reclaim([ID], { account: giver.account });
    expect(await token.read.balanceOf([giver.account.address])).to.equal(before + AMOUNT);
  });

  it("does not let a stranger take back someone else's gift", async function () {
    const { gift, token, giver, stranger } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(0)], { account: giver.account });
    await time.increase(31 * DAY);

    await expect(
      gift.write.reclaim([ID], { account: stranger.account })
    ).to.be.rejectedWith("NotTheGiver");
  });

  it("refuses a duplicate gift id and a zero amount", async function () {
    const { gift, token, giver } = await loadFixture(deployed);
    await gift.write.create([ID, token.address, AMOUNT, await unlockAt(DAY)], { account: giver.account });

    await expect(
      gift.write.create([ID, token.address, AMOUNT, await unlockAt(DAY)], { account: giver.account })
    ).to.be.rejectedWith("GiftExists");

    const other = keccak256(encodePacked(["bytes32"], ["0x" + "c3".repeat(32)]));
    await expect(
      gift.write.create([other, token.address, 0n, await unlockAt(DAY)], { account: giver.account })
    ).to.be.rejectedWith("ZeroAmount");
  });

  it("agrees with the client on how a secret maps to an id", async function () {
    const { gift } = await loadFixture(deployed);
    expect(await gift.read.idOf([SECRET])).to.equal(ID);
  });
});
