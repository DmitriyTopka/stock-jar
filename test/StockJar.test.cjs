const { expect } = require("chai");
const hre = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox-viem/network-helpers");

const REGISTRY = "0x8453000000000000000000000000000000000002";
const POLICY = 5n;
const DAY = 24 * 60 * 60;
const ONE = 100000000n; // 1 share with 8 decimals
const CAP = 100n * ONE;
const State = { Collecting: 0, Opened: 1, Refunding: 2 };

async function deployed() {
  const [creator, recipient, alice, bob, carol, stranger] = await hre.viem.getWalletClients();

  // Put a policy registry at the real B20 precompile address.
  const tmp = await hre.viem.deployContract("MockPolicyRegistry");
  const pub = await hre.viem.getPublicClient();
  const code = await pub.getCode({ address: tmp.address });
  await hre.network.provider.send("hardhat_setCode", [REGISTRY, code]);
  const registry = await hre.viem.getContractAt("MockPolicyRegistry", REGISTRY);

  const token = await hre.viem.deployContract("MockB20");
  const jar = await hre.viem.deployContract("StockJar");
  for (const w of [alice, bob, carol]) {
    await token.write.mint([w.account.address, 10n * ONE]);
    await token.write.approve([jar.address, 10n * ONE], { account: w.account });
  }
  return { jar, token, registry, creator, recipient, alice, bob, carol, stranger, pub };
}

async function at(secondsFromNow) {
  return BigInt((await time.latest()) + secondsFromNow);
}

async function newJar(f, { unlockIn = DAY, expiresIn = 30 * DAY, cap = CAP, token } = {}) {
  await f.jar.write.create(
    [token ?? f.token.address, f.recipient.account.address, await at(unlockIn), await at(expiresIn), cap, "Masha turns 10"],
    { account: f.creator.account }
  );
  return await f.jar.read.jarCount();
}

async function fill(f, id) {
  await f.jar.write.contribute([id, 2n * ONE, "from Alice"], { account: f.alice.account });
  await f.jar.write.contribute([id, 3n * ONE, "from Bob"], { account: f.bob.account });
  await f.jar.write.contribute([id, 1n * ONE, "from Carol"], { account: f.carol.account });
}

const bal = (f, w) => f.token.read.balanceOf([w.account ? w.account.address : w]);
const state = async (f, id) => (await f.jar.read.jars([id]))[7];

describe("StockJar", function () {
  describe("create", function () {
    it("refuses a recipient the token's receiver policy blocks", async function () {
      const f = await loadFixture(deployed);
      await f.registry.write.setBlocked([POLICY, f.recipient.account.address, true]);
      await expect(newJar(f)).to.be.rejectedWith("RecipientNotEligible");
    });

    it("refuses dates in the past or an expiry before the unlock", async function () {
      const f = await loadFixture(deployed);
      await expect(newJar(f, { unlockIn: -10 })).to.be.rejectedWith("BadDates");
      await expect(newJar(f, { unlockIn: DAY, expiresIn: DAY })).to.be.rejectedWith("BadDates");
      await expect(newJar(f, { cap: 0n })).to.be.rejectedWith("ZeroAmount");
    });
  });

  describe("contribute", function () {
    it("records each contributor's own share and the total", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);

      expect(await f.jar.read.shareOf([id, f.alice.account.address])).to.equal(2n * ONE);
      expect(await f.jar.read.shareOf([id, f.bob.account.address])).to.equal(3n * ONE);
      expect((await f.jar.read.jars([id]))[6]).to.equal(6n * ONE);
      expect(await bal(f, f.jar.address)).to.equal(6n * ONE);
    });

    it("keeps the note on chain in the Contributed event", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await f.jar.write.contribute([id, ONE, "for your first car"], { account: f.alice.account });
      const logs = await f.jar.getEvents.Contributed();
      expect(logs[0].args.note).to.equal("for your first car");
      expect(logs[0].args.amount).to.equal(ONE);
    });

    it("stops at the cap and after the unlock date", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f, { cap: 3n * ONE });
      await f.jar.write.contribute([id, 2n * ONE, ""], { account: f.alice.account });
      await expect(
        f.jar.write.contribute([id, 2n * ONE, ""], { account: f.bob.account })
      ).to.be.rejectedWith("CapExceeded");

      await time.increase(DAY + 1);
      await expect(
        f.jar.write.contribute([id, ONE, ""], { account: f.bob.account })
      ).to.be.rejectedWith("TooLate");
    });

    it("cannot take shares from a blocked contributor (the token refuses)", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await f.registry.write.setBlocked([POLICY, f.alice.account.address, true]);
      await expect(
        f.jar.write.contribute([id, ONE, ""], { account: f.alice.account })
      ).to.be.rejectedWith("TransferFailed");
    });
  });

  describe("open", function () {
    it("only the recipient, only from the unlock date", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);
      await expect(f.jar.write.open([id], { account: f.recipient.account })).to.be.rejectedWith("TooEarly");
      await time.increase(DAY + 1);
      await expect(f.jar.write.open([id], { account: f.creator.account })).to.be.rejectedWith("NotRecipient");
      await expect(f.jar.write.open([id], { account: f.stranger.account })).to.be.rejectedWith("NotRecipient");
    });

    it("hands the whole jar to the recipient once", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);
      await time.increase(DAY + 1);

      await f.jar.write.open([id], { account: f.recipient.account });
      expect(await bal(f, f.recipient)).to.equal(6n * ONE);
      expect(await bal(f, f.jar.address)).to.equal(0n);
      expect(await state(f, id)).to.equal(State.Opened);
      await expect(f.jar.write.open([id], { account: f.recipient.account })).to.be.rejectedWith("NotCollecting");
    });

    it("switches to refunds instead of paying a recipient who became ineligible", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);
      await time.increase(DAY + 1);
      await f.registry.write.setBlocked([POLICY, f.recipient.account.address, true]);

      await f.jar.write.open([id], { account: f.recipient.account }); // does not revert
      expect(await state(f, id)).to.equal(State.Refunding);
      expect(await bal(f, f.recipient)).to.equal(0n);
    });

    it("waits out a token pause without changing the jar", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);
      await time.increase(DAY + 1);
      await f.token.write.setPaused([true]);
      await expect(f.jar.write.open([id], { account: f.recipient.account })).to.be.rejectedWith("TokenPaused");
      expect(await state(f, id)).to.equal(State.Collecting);

      await f.token.write.setPaused([false]);
      await f.jar.write.open([id], { account: f.recipient.account });
      expect(await bal(f, f.recipient)).to.equal(6n * ONE);
    });

    it("cannot open after the expiry date", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f, { unlockIn: DAY, expiresIn: 2 * DAY });
      await fill(f, id);
      await time.increase(2 * DAY + 1);
      await expect(f.jar.write.open([id], { account: f.recipient.account })).to.be.rejectedWith("Expired");
    });
  });

  describe("refunds", function () {
    it("an ineligible recipient sends every contributor exactly their part back", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);
      await f.registry.write.setBlocked([POLICY, f.recipient.account.address, true]);

      // Anyone can switch it, even before the unlock date.
      await f.jar.write.enableRefunds([id], { account: f.stranger.account });
      for (const w of [f.alice, f.bob, f.carol]) {
        await f.jar.write.refund([id, w.account.address], { account: f.stranger.account });
        expect(await bal(f, w)).to.equal(10n * ONE); // whole balance back
      }
      expect(await bal(f, f.jar.address)).to.equal(0n);
      expect(await bal(f, f.stranger)).to.equal(0n);
    });

    it("an expired jar refunds the same way", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f, { unlockIn: DAY, expiresIn: 2 * DAY });
      await fill(f, id);
      await expect(f.jar.write.enableRefunds([id])).to.be.rejectedWith("StillEligible");
      await time.increase(2 * DAY + 1);
      await f.jar.write.enableRefunds([id]);
      await f.jar.write.refund([id, f.bob.account.address], { account: f.bob.account });
      expect(await bal(f, f.bob)).to.equal(10n * ONE);
      await expect(
        f.jar.write.refund([id, f.bob.account.address], { account: f.bob.account })
      ).to.be.rejectedWith("NothingToRefund");
    });

    it("no refunds from a jar that is still collecting or already opened", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f);
      await fill(f, id);
      await expect(f.jar.write.refund([id, f.alice.account.address])).to.be.rejectedWith("NotCollecting");
      await time.increase(DAY + 1);
      await f.jar.write.open([id], { account: f.recipient.account });
      await expect(f.jar.write.enableRefunds([id])).to.be.rejectedWith("NotCollecting");
    });

    it("the creator gets no special power over anyone's part", async function () {
      const f = await loadFixture(deployed);
      const id = await newJar(f, { unlockIn: DAY, expiresIn: 2 * DAY });
      await fill(f, id);
      await time.increase(2 * DAY + 1);
      await f.jar.write.enableRefunds([id], { account: f.creator.account });
      await f.jar.write.refund([id, f.alice.account.address], { account: f.creator.account });
      expect(await bal(f, f.creator)).to.equal(0n);
      expect(await bal(f, f.alice)).to.equal(10n * ONE);
    });
  });

  it("works with a plain ERC-20 that has no policy, treating everyone as eligible", async function () {
    const f = await loadFixture(deployed);
    const plain = await hre.viem.deployContract("MockERC20");
    await plain.write.mint([f.alice.account.address, ONE]);
    await plain.write.approve([f.jar.address, ONE], { account: f.alice.account });
    const id = await newJar(f, { token: plain.address });
    await f.jar.write.contribute([id, ONE, ""], { account: f.alice.account });
    await time.increase(DAY + 1);
    await f.jar.write.open([id], { account: f.recipient.account });
    expect(await plain.read.balanceOf([f.recipient.account.address])).to.equal(ONE);
  });
});
