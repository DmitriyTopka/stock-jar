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

  if (BLOCKED.has(country.toUpperCase())) {
    const url = req.nextUrl.clone();
    url.pathname = "/unavailable";
    return NextResponse.rewrite(url);
  }
  const res = NextResponse.next();
  res.headers.set("x-geo-country", country);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|unavailable).*)"],
};
