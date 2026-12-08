"use client";

import { useCapabilities, useSendCalls, useWriteContract, useSendTransaction, useConfig } from "wagmi";
import { waitForCallsStatus } from "@wagmi/core";
import { base } from "wagmi/chains";
import type { Abi } from "viem";
import { DATA_SUFFIX } from "./builderCode";

type ContractCall = {
  address: `0x${string}`;
  abi: Abi | readonly unknown[];
  functionName: string;
  args: readonly unknown[];
};

type RawCall = { to: `0x${string}`; data: `0x${string}`; dataRaw?: `0x${string}`; value: bigint };

/**
 * Sends transactions with the Base Builder Code attached, whichever kind of
 * wallet the visitor brought.
 *
 * Plain wallets take the attribution suffix appended to calldata, which is what
 * ERC-8021 describes. Smart wallets do not: they wrap the call in a user
 * operation, and a suffix glued onto the inner calldata is dropped on the way -
 * we watched exactly that happen to a real claim, where the sender onchain was
 * a bundler and the suffix was gone. For those wallets EIP-5792 carries the
 * suffix as a capability instead, and the wallet puts it where it survives.
 *
 * `optional: true` means a wallet that speaks 5792 but not this capability
 * still executes the call rather than rejecting it.
 */
export function useAttributedTx() {
  const config = useConfig();
  const { data: capabilities } = useCapabilities();
  const { sendCallsAsync } = useSendCalls();
  const { writeContractAsync } = useWriteContract();
  const { sendTransactionAsync } = useSendTransaction();

  const speaks5792 = Boolean(capabilities && Object.keys(capabilities).length > 0);
  // A wallet that rebuilds calldata will strip a suffix we glue on, but it must
  // honour the suffix if it declares the capability itself.
  const chainCaps = (capabilities as Record<number, Record<string, { supported?: boolean }>> | undefined)?.[base.id];
  const declaresSuffix = Boolean(chainCaps?.dataSuffix?.supported);
  const suffixCapability = DATA_SUFFIX
    ? { dataSuffix: { value: DATA_SUFFIX, optional: true } }
    : undefined;

  async function viaCalls(calls: unknown[]): Promise<`0x${string}`> {
    const { id } = await sendCallsAsync({
      calls: calls as never,
      capabilities: suffixCapability as never,
    });
    const status = await waitForCallsStatus(config, { id });
    const hash = status.receipts?.[0]?.transactionHash;
    if (!hash) throw new Error("The wallet reported no transaction");
    return hash as `0x${string}`;
  }

  return {
    /** True when the wallet can carry attribution through a user operation. */
    batched: speaks5792,

    async writeContract(call: ContractCall): Promise<`0x${string}`> {
      if (speaks5792) return viaCalls([call]);
      return writeContractAsync({
        address: call.address,
        abi: call.abi as Abi,
        functionName: call.functionName,
        args: call.args as never,
        dataSuffix: DATA_SUFFIX,
      } as never);
    },

    /**
     * For calldata built elsewhere, such as a swap router's own route. The
     * suffix is already inside `data` - our own API puts it there.
     *
     * This one never goes through sendCalls, on purpose. A wallet that speaks
     * EIP-5792 is free to re-encode the batch it is handed, and we watched a
     * suffix disappear between a page that provably sent it and the transaction
     * that landed onchain. A plain eth_sendTransaction carries the bytes we
     * hand it, verbatim - checked against a real swap on Base.
     */
    async sendRaw(call: RawCall): Promise<`0x${string}`> {
      if (declaresSuffix && DATA_SUFFIX && call.dataRaw) {
        // The wallet promises to attach it, so hand over the untouched route.
        const { id } = await sendCallsAsync({
          calls: [{ to: call.to, data: call.dataRaw, value: call.value }] as never,
          capabilities: { dataSuffix: { value: DATA_SUFFIX, optional: true } } as never,
        });
        const status = await waitForCallsStatus(config, { id });
        const hash = status.receipts?.[0]?.transactionHash;
        if (!hash) throw new Error("The wallet reported no transaction");
        return hash as `0x${string}`;
      }
      // chainId pins the send to Base: wagmi refuses rather than sending a Base
      // route on whatever chain the wallet happens to be on.
      return sendTransactionAsync({ to: call.to, data: call.data, value: call.value, chainId: base.id });
    },

    /** What the connected wallet says about carrying attribution. */
    walletDeclaresSuffix: declaresSuffix,
  };
}
