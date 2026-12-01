"use client";

import { useAccount, useSwitchChain, useWriteContract } from "wagmi";
import type { Abi } from "viem";
import { useAttributedTx } from "./useAttributedTx";
import { JAR_CHAIN, JAR_LOCAL } from "./jar";

type Call = { address: `0x${string}`; abi: Abi | readonly unknown[]; functionName: string; args: readonly unknown[] };

/** Sends jar transactions on the jar's chain. On Base the Builder Code rides
 *  along (useAttributedTx); on the local node there is nothing to attribute. */
export function useJarTx() {
  const { chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const attributed = useAttributedTx();

  return async function send(call: Call): Promise<`0x${string}`> {
    if (chainId !== JAR_CHAIN.id) await switchChainAsync({ chainId: JAR_CHAIN.id });
    if (JAR_LOCAL) {
      return writeContractAsync({
        address: call.address, abi: call.abi as Abi, functionName: call.functionName,
        args: call.args as never, chainId: JAR_CHAIN.id,
      } as never);
    }
    return attributed.writeContract(call);
  };
}
