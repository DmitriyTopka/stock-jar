import { NextResponse } from "next/server";
import { BASE_CHAIN_ID, NATIVE_ETH, stockByTicker } from "@/lib/tokens";
import { DATA_SUFFIX } from "@/lib/builderCode";

// Routes a plain ETH balance into a tokenized stock through LI.FI, which
// aggregates 1inch, Aerodrome and the rest. No API key, no custody: the route
// only builds the transaction, the user's own wallet signs it.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ticker = url.searchParams.get("ticker") ?? "";
  const usd = Number(url.searchParams.get("usd") ?? "0");
  const from = url.searchParams.get("from") ?? "";

  const stock = stockByTicker(ticker);
  if (!stock) return NextResponse.json({ error: "unknown ticker" }, { status: 400 });
  if (!stock.market) return NextResponse.json({ error: "no market for this ticker yet" }, { status: 400 });
  // Ceiling is the largest size actually measured against the live pools on
  // 03.09.2026: $20k in AAPLc still routed with a 0.31% spread. We do not allow
  // more than we have tested.
  if (!(usd >= 0.1 && usd <= 25000)) {
    return NextResponse.json({ error: "amount must be between $0.10 and $25,000" }, { status: 400 });
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(from)) return NextResponse.json({ error: "bad address" }, { status: 400 });

  const ethInfo = await fetch(
    `https://li.quest/v1/token?chain=${BASE_CHAIN_ID}&token=${NATIVE_ETH}`,
    { next: { revalidate: 30 } },
  ).then((r) => r.json());
  const ethPrice = Number(ethInfo?.priceUSD);
  if (!ethPrice) return NextResponse.json({ error: "no eth price" }, { status: 502 });

  const wei = BigInt(Math.floor((usd / ethPrice) * 1e18));

  // The real share's last price, so the page can say how far the token trades
  // above or below it before anyone signs (weekends and nights can drift).
  // One AAPLc follows one AAPL share: jar #1 holds 0.0028 AAPLc bought for
  // $0.98, about $350 each, the Nasdaq price that day. If this source fails
  // the line is simply left out; the swap does not depend on it.
  const ref = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(stock.ticker.replace(/c$/, ""))}?interval=1d&range=1d`,
    { next: { revalidate: 300 }, headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(2500) },
  ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const refMeta = ref?.chart?.result?.[0]?.meta;
  const refPriceUSD = Number(refMeta?.regularMarketPrice) > 0 ? Number(refMeta.regularMarketPrice) : null;
  const refTime = Number(refMeta?.regularMarketTime) || null;

  const q = await fetch(
    `https://li.quest/v1/quote?fromChain=${BASE_CHAIN_ID}&toChain=${BASE_CHAIN_ID}` +
      `&fromToken=${NATIVE_ETH}&toToken=${stock.address}&fromAmount=${wei}` +
      `&fromAddress=${from}&slippage=0.01`,
    { cache: "no-store" },
  );
  const d = await q.json();
  if (!q.ok || !d?.transactionRequest) {
    return NextResponse.json({ error: d?.message ?? "no route" }, { status: 502 });
  }

  // Attribution is attached here, on the server, rather than in the browser.
  // The router builds this calldata for us, so the suffix has exactly one place
  // to be added and one place to go wrong - and it can be checked with curl.
  const data: string = d.transactionRequest.data;
  const attributed = DATA_SUFFIX ? data + DATA_SUFFIX.slice(2) : data;

  return NextResponse.json({
    ticker: stock.ticker,
    builderCodeAttached: Boolean(DATA_SUFFIX),
    // Raw route calldata, for wallets that take attribution as an EIP-5792
    // capability instead of trailing bytes.
    dataRaw: data,
    tool: d.toolDetails?.name ?? null,
    fromAmountUSD: d.estimate?.fromAmountUSD ?? null,
    toAmountUSD: d.estimate?.toAmountUSD ?? null,
    toAmount: d.estimate?.toAmount ?? null,
    // The least the swap will deliver after 1% slippage; below it the router
    // reverts on chain. Shown to the chipper before they sign.
    toAmountMin: d.estimate?.toAmountMin ?? null,
    fromAmountWei: String(wei),
    ethPriceUSD: ethPrice,
    usd,
    refPriceUSD,
    refTime,
    tx: {
      to: d.transactionRequest.to,
      data: attributed,
      value: d.transactionRequest.value,
    },
  });
}
