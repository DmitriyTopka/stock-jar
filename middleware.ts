import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Coinbase Tokenized Stocks are not available to U.S. persons, and the Base
// Builder Quest rules put any project that enables trading for U.S. users out
// of scope. We block at the edge on the hosting provider's IP country header
// and state the rule plainly instead of hiding it.
const BLOCKED = new Set(["US"]);

export function middleware(req: NextRequest) {
  const country =
    req.headers.get("x-vercel-ip-country") ??
    req.headers.get("cf-ipcountry") ??
    "";

  // Link-preview crawlers (X, Telegram, Slack...) often fetch from US servers.
  // Nobody in the US gets the app, whatever their User-Agent says: they get the
  // /unavailable page. Only the static preview images pass, and for a jar link
  // the /unavailable page carries that jar's preview tags, so a link pasted in
  // X still shows its card without serving the app to anyone.
  const path = req.nextUrl.pathname;
  const previewAsset = /^\/jar(\/\d{1,9})?\/opengraph-image$/.test(path);
  // Pictures in /public (the jar, the coins, the background) are only pictures:
  // without them a visitor from the US saw broken image icons on the view-only pages.
  const staticImage = /^\/jar\/[\w.-]+\.(?:webp|png|jpe?g)$/.test(path);
  // Read-only pages: a judge or visitor in the US can see what a jar is and
  // check the proof, but the pages switch off every button that trades (see
  // lib/geo.ts). The quote and price APIs, /gift, /claim and /shop stay closed.
  const viewOnly =
    /^\/(jar(\/\d{1,9})?|proof|api\/jar\/\d{1,9}|api\/stats|icon\.svg)$/.test(path) ||
    (path === "/" && process.env.NEXT_PUBLIC_SITE === "jar");
  const us = BLOCKED.has(country.toUpperCase());

  if (us && !previewAsset && !staticImage && !viewOnly) {
    const url = req.nextUrl.clone();
    const jar = /^\/jar\/(\d{1,9})$/.exec(req.nextUrl.pathname)?.[1];
    url.pathname = "/unavailable";
    const home = req.nextUrl.pathname === "/jar" || req.nextUrl.pathname === "/";
    url.search = jar ? `?jar=${jar}` : home ? "?jar=home" : "";
    return NextResponse.rewrite(url);
  }
  // The Stock Jar deployment (NEXT_PUBLIC_SITE=jar) is its own site: its front
  // door is the jar page. The Gift a Share deployment never sets this.
  if (process.env.NEXT_PUBLIC_SITE === "jar" && req.nextUrl.pathname === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/jar";
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("x-geo-country", country);
  res.cookies.set("sj_geo", us ? "US" : "", { path: "/", sameSite: "lax", secure: true });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|unavailable).*)"],
};
