import { NextResponse } from "next/server";
import { STOCKS, BASE_CHAIN_ID } from "@/lib/tokens";

export const revalidate = 30;

type Priced = {
  ticker: string;
  label: string;
  address: string;
  name: string | null;
  logo: string | null;
  priceUSD: number | null;
  decimals: number | null;
  market: boolean;
};

async function one(s: (typeof STOCKS)[number]): Promise<Priced> {
  const base = { ticker: s.ticker, label: s.label, address: s.address, market: s.market };
  try {
    const r = await fetch(
      `https://li.quest/v1/token?chain=${BASE_CHAIN_ID}&token=${s.address}`,
      { next: { revalidate: 30 } },
    );
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    return {
      ...base,
      name: d.name ?? null,
      logo: d.logoURI ?? null,
      // Tickers without a market report a placeholder price of 1e-10. Showing
      // that as "$0.00" would be worse than showing nothing.
      priceUSD: s.market && Number(d.priceUSD) > 0.01 ? Number(d.priceUSD) : null,
      decimals: d.decimals ?? null,
    };
  } catch {
    return { ...base, name: null, logo: null, priceUSD: null, decimals: null };
  }
}

export async function GET() {
  const items = await Promise.all(STOCKS.map(one));
  return NextResponse.json({ items, at: new Date().toISOString() });
}
