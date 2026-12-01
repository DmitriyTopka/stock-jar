#!/bin/sh
# Read-only check against Base mainnet: which policy guards transfers of a
# tokenized stock, whether transfers are paused, and what the policy registry
# says about a few addresses. No keys, no transactions, free.
# Usage: sh scripts/probe_b20_policy.sh [token] [address...]
RPC=${RPC:-https://base-rpc.publicnode.com}
TOKEN=${1:-0xb200000000000000000000C2e324d24d7eEcd1fb}   # AAPLc
shift 2>/dev/null
ADDRS=${*:-"0x1111111111111111111111111111111111111111 0x098B716B8Aaf21512996dC57EB0615e2383E2f96"}
REG=0x8453000000000000000000000000000000000002
RECEIVER=8a4b3fa2d8b921852bc0089c6ef0958aa6961897be36fd731330fe2cd23f8363
call() { curl -s -m 15 -X POST "$RPC" -H 'content-type: application/json' \
  --data "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_call\",\"params\":[{\"to\":\"$1\",\"data\":\"$2\"},\"latest\"]}" \
  | sed -E 's/.*"result":"0x0*([0-9a-fA-F]*)".*/\1/'; }
P=$(call "$TOKEN" "0xdb3de624$RECEIVER"); P=${P:-0}
echo "token $TOKEN receiver policy id: $((0x$P))"
PZ=$(call "$TOKEN" 0xbc61e7330000000000000000000000000000000000000000000000000000000000000000)
echo "transfers paused: $([ "${PZ:-0}" = "1" ] && echo yes || echo no)"
PID=$(printf '%064x' $((0x$P)))
for a in $ADDRS; do
  A=$(printf '%064s' "${a#0x}" | tr ' ' 0 | tr 'A-F' 'a-f')
  R=$(call $REG "0x55a1179e$PID$A")
  echo "$a eligible: $([ "${R:-0}" = "1" ] && echo yes || echo NO)"
done
