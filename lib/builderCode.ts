// Base Builder Code attribution (ERC-8021).
// The code itself lives in NEXT_PUBLIC_BUILDER_CODE and is claimed at base.dev.
// Until it is set, transactions go out unattributed - nothing else breaks.
import { Attribution } from "ox/erc8021";

const code = process.env.NEXT_PUBLIC_BUILDER_CODE?.trim();

export const DATA_SUFFIX: `0x${string}` | undefined = code
  ? Attribution.toDataSuffix({ codes: [code] })
  : undefined;

/** Appends the attribution suffix to raw calldata built by an external router. */
export function withBuilderCode(data: `0x${string}`): `0x${string}` {
  if (!DATA_SUFFIX) return data;
  return (data + DATA_SUFFIX.slice(2)) as `0x${string}`;
}
