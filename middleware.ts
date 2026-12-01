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

  // Link-preview crawlers (X, Telegram, Slack, Discord, iMessage, Facebook)
  // often fetch from US servers. They only read the title and the preview
  // image and never trade, so they get the page; people in the US do not.
  const ua = req.headers.get("user-agent") ?? "";
  const previewBot = /Twitterbot|TelegramBot|Slackbot|Discordbot|facebookexternalhit|LinkedInBot|WhatsApp|Applebot/i.test(ua);
  const previewAsset = /\/opengraph-image/.test(req.nextUrl.pathname);

  if (BLOCKED.has(country.toUpperCase()) && !previewBot && !previewAsset) {
    const url = req.nextUrl.clone();
    url.pathname = "/unavailable";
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
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|unavailable).*)"],
};
