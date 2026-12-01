// A drawn jar: one coloured band per person who put something in, thickness by
// how much they put in. The lid sits closed until the jar is opened, lifts when
// the recipient opens it, and the glass turns dashed while shares go back.
// Plain SVG, no animation library, so it stays light inside wallet browsers.

export const PALETTE = ["#4f8cff", "#4ade80", "#fbbf24", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#f87171"];

export function colorFor(i: number) {
  return PALETTE[i % PALETTE.length];
}

type Band = { amount: number };

export default function JarArt({ bands, state, size = 180 }: { bands: Band[]; state: "collecting" | "opened" | "refunding"; size?: number }) {
  const total = bands.reduce((s, b) => s + b.amount, 0);
  // How full the glass looks: grows with the number of people, not the dollar
  // amount, so a jar with five friends and $10 still looks like a full jar.
  const fill = bands.length === 0 ? 0 : Math.min(0.9, 0.3 + bands.length * 0.12);
  const top = 52, bottom = 176, h = bottom - top;
  let y = bottom;
  const rects = bands.map((b, i) => {
    const bh = total > 0 ? (b.amount / total) * h * fill : 0;
    y -= bh;
    return <rect key={i} x={34} y={y} width={112} height={bh} fill={colorFor(i)} opacity={0.9} />;
  });
  const lidY = state === "opened" ? 14 : 34;
  const lidRotate = state === "opened" ? "rotate(-14 90 40)" : undefined;

  return (
    <svg width={size} height={size * (200 / 180)} viewBox="0 0 180 200" role="img"
      aria-label={state === "opened" ? "An opened jar" : `A jar with ${bands.length} ${bands.length === 1 ? "person" : "people"} in it`}>
      <defs>
        <clipPath id="glass"><rect x={34} y={top} width={112} height={h} rx={22} /></clipPath>
      </defs>
      <g clipPath="url(#glass)">
        <rect x={34} y={top} width={112} height={h} fill="#141519" />
        {rects}
      </g>
      <rect x={34} y={top} width={112} height={h} rx={22} fill="none" stroke="#8a8f98" strokeWidth={3}
        strokeDasharray={state === "refunding" ? "8 6" : undefined} />
      <rect x={46} y={top - 10} width={88} height={14} rx={5} fill="none" stroke="#8a8f98" strokeWidth={3} />
      <g transform={lidRotate}>
        <rect x={40} y={lidY} width={100} height={14} rx={6} fill={state === "opened" ? "#4ade80" : "#26282f"} stroke="#8a8f98" strokeWidth={2} />
      </g>
      <path d="M52 70 Q50 110 54 150" stroke="#ffffff" strokeOpacity={0.12} strokeWidth={6} fill="none" strokeLinecap="round" />
    </svg>
  );
}
