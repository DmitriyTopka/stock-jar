"use client";

import { WagmiProvider, createConfig, http } from "wagmi";
import { base } from "wagmi/chains";
import { coinbaseWallet, injected } from "wagmi/connectors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

// Deliberately plain wagmi, no OnchainKitProvider: its default provider set
// pulls the baseAccount connector, which drags in @coinbase/cdp-sdk and the
// @x402/* packages that are not part of this install and break the build.
// We only need connect + sendTransaction, and wagmi gives both.
const wagmiConfig = createConfig({
  chains: [base],
  connectors: [
    coinbaseWallet({ appName: "Gift a Share", preference: "all" }),
    injected(),
  ],
  transports: { [base.id]: http() },
});

// No dataSuffix here on purpose. viem honours a client-level dataSuffix, but
// wagmi never forwards one from its config - the word does not appear anywhere
// in @wagmi/core. Attribution is applied per call in lib/useAttributedTx.ts,
// where we can also pick the right mechanism for smart wallets.

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
