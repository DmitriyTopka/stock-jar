# Stock Jar

A group gift in real tokenized stock, on Base.

Friends chip in from 10 cents. The money turns into a real stock right away (for example Apple, as AAPLc), and it sits in one jar for one person. That person opens the jar on their day and the stock lands in their wallet. If nobody opens it in time, the jar switches to returns and every friend gets back exactly what they put in.

Live: https://stockgift-pi.vercel.app/jar
Proof page (every number read from Base on load): https://stockgift-pi.vercel.app/proof
Built for Base Stocks Maxxing, Meme and Community Economies track.

## Why

Group gifts today mean one person collects everyone's money in a chat and buys a gift card. Someone has to hold the cash, and the gift is forgotten in a month. A jar of stock is something the person keeps, and nobody in the group ever holds anyone else's money.

## How it works

1. Anyone creates a jar: one stock, one recipient wallet, an opening day and a last day.
2. Friends chip in. They pay in ETH on Base; the page buys the stock through LI.FI and puts it in the jar. Each part is recorded per person (`shareOf`), and it stays theirs until the jar is opened.
3. On the opening day the recipient presses Open and receives the stock itself.
4. If the last day passes, anyone can switch the jar to returns, and each part goes back only to the wallet that put it in.

Before a jar starts, and again on opening, the contract asks the stock's own policy registry (`0x8453…0002`) whether the recipient may hold that stock. A jar for a blocked wallet never starts, and if a recipient becomes ineligible later, the jar switches to returns. The rule belongs to the stock issuer, not to us.

## Contract

`contracts/StockJar.sol`, deployed on Base mainnet at
[`0xbc82dac198309c48adc90c8295c39a70781cf946`](https://basescan.org/address/0xbc82dac198309c48adc90c8295c39a70781cf946#code)
in block 64640759 (1 December 2026, during the season). Source verified on Basescan (exact match) and Sourcify.

No owner, no admin, no upgrade proxy. Functions: `create`, `contribute`, `open`, `enableRefunds`, `refund`, `isEligible`.

Tests: `npx hardhat test` (16 cases in `test/StockJar.test.cjs`, run against a mock stock with a mock policy registry).

## Mainnet run, 8 December 2026

| Step | Transaction |
|---|---|
| A friend chips in | [0xcae077…a60a](https://basescan.org/tx/0xcae0770cabf50dfb9fae0a9c52a71f80eaedfd7eb224c623f67bf0d20ddda60a) |
| The recipient opens jar 1 | [0xfd10d6…a08c](https://basescan.org/tx/0xfd10d64abc9db3682cc1ffa00a8b2a1f38613b389ebcf2bc292109e01728a08c) |
| Jar 4 expired, the part goes back | [0x9b13a3…bccb](https://basescan.org/tx/0x9b13a3dd9ccf501c0c711c36cfc40dc6bbddbeb9aaf99ec3bb4441e66536bccb) |

Honest status: every transaction so far is my own test. The /proof page marks test jars and never counts them as real use.

## Code map

- `contracts/StockJar.sol`: the jar.
- `app/jar/`: start a jar, the jar page, chip in, open, take your part back.
- `app/proof/` and `lib/jarStats.ts`: the public proof page, read from Base logs.
- `scripts/`: deploy, create a jar, switch an expired jar to returns.
- `middleware.ts`: tokenized stocks are not offered to US users, so the site does not serve them.

The repository started from my earlier project Gift a Share (one person gifts a stock). The first commit is that snapshot; everything about the jar was built during Stocks Maxxing, from 1 December.

## Run locally

```bash
npm install
NEXT_PUBLIC_SITE=jar npm run dev
```

## Built with AI help

I wrote this with Claude Code as a pair: it drafted code and texts, I decided what to build, checked every transaction on Basescan and signed my own wallet operations.

