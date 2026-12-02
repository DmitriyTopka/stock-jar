// Turns what the contract says about a jar into the things drawn inside it.
// One coin per Contributed event, never more and never fewer: if three people
// chipped in once each, the jar holds exactly three coins. A person who chipped
// in twice gets two coins of the same colour. Once someone's part has gone back
// to them (Refunded), their coins leave the jar.

export type JarCoin = {
  who: string;       // lowercase address
  color: string;     // same colour as that person's dot in the list
  amount: bigint;    // stock units in this one contribution
  note: string;
  index: number;     // 0 for the oldest contribution; stable as new ones arrive
};

export function jarCoins(
  entries: { who: string; amount: bigint; note: string }[],
  refunded: Set<string>,
  colorOf: Map<string, string>,
): JarCoin[] {
  // Entries come newest first, so count from the end: the oldest is 0 and a
  // new contribution never renumbers the coins already in the jar.
  const coins: JarCoin[] = [];
  entries.forEach((e, i) => {
    const index = entries.length - 1 - i;
    const who = e.who.toLowerCase();
    if (refunded.has(who)) return;
    coins.push({ who, color: colorOf.get(who) ?? "#e8b04b", amount: e.amount, note: e.note, index });
  });
  return coins.reverse();
}
