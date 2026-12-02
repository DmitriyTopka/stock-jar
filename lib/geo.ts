"use client";

import { useEffect, useState } from "react";

// The edge middleware sets this cookie on every page it lets through. Viewers
// in the United States may look at jars and the proof page (nothing there
// trades), but every button that buys, puts in, opens or returns stock is
// switched off for them: Coinbase Tokenized Stocks are not available to U.S.
// persons. null until the cookie is read, so no button flashes on first paint.
export function useViewOnly(): boolean | null {
  const [v, setV] = useState<boolean | null>(null);
  useEffect(() => {
    const m = /(?:^|;\s*)sj_geo=([A-Z]{0,2})/.exec(document.cookie);
    setV((m?.[1] ?? "") === "US");
  }, []);
  return v;
}

export const VIEW_ONLY_NOTE =
  "View only from the United States. Coinbase Tokenized Stocks are not available to U.S. persons, so chipping in, opening and returning are switched off here. Everything on this page is still read live from Base mainnet.";
