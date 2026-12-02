// A drawn jar: one coloured layer per person who put something in, thickness
// by how much they put in, in the same colour as that person's dot in the
// list below it. The lid sits closed until the jar is opened, lifts when the
// recipient opens it, and the glass turns dashed while shares go back.
// The same jar is drawn on the home page, the jar page and the link preview,
// so what people see always matches what is in the contract.
// Plain SVG, no animation library, so it stays light inside wallet browsers.

// Muted, warm, and in a fixed order: the first person is always blue, the
// second sage, and so on. The link preview imports the same list.
export const PALETTE = ["#6f93d6", "#8fb39a", "#e8b04b", "#d98ba3", "#a99be0", "#6fbcc2", "#c9785b", "#d8c7a3"];

export function colorFor(i: number) {
  return PALETTE[i % PALETTE.length];
}

type Band = { amount: number };
type State = "collecting" | "opened" | "refunding";

export default function JarArt({ bands, state, size = 180, tag }: {
  bands: Band[]; state: State; size?: number;
  // A paper tag on the neck: who it is for and the day it opens.
  tag?: { to: string; date: string };
}) {
  const total = bands.reduce((s, b) => s + b.amount, 0);
  // How full the glass looks: grows with the number of people, not the dollar
  // amount, so a jar with five friends and $10 still looks like a full jar.
  const fill = bands.length === 0 ? 0 : Math.min(0.88, 0.3 + bands.length * 0.12);
  const top = 58, bottom = 184, left = 30, right = 150, h = bottom - top;
  const id = `jar-${state}-${bands.length}-${size}`;
  let y = bottom;
  const layers = bands.map((b, i) => {
    const bh = total > 0 ? (b.amount / total) * h * fill : 0;
    y -= bh;
    return (
      <g key={i}>
        <rect x={left} y={y} width={right - left} height={bh} fill={colorFor(i)} opacity={state === "refunding" ? 0.55 : 0.92} />
        {bh > 3 && <rect x={left} y={y} width={right - left} height={1.2} fill="#fff" opacity={0.18} />}
      </g>
    );
  });
  const opened = state === "opened";

  return (
    <svg width={size} height={size * (210 / 180)} viewBox="0 0 180 210" role="img"
      aria-label={opened ? "An opened jar" : `A jar with ${bands.length} ${bands.length === 1 ? "person" : "people"} in it`}>
      <defs>
        <clipPath id={`${id}-c`}><rect x={left} y={top} width={right - left} height={h} rx={26} /></clipPath>
        <linearGradient id={`${id}-g`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f2ebdd" stopOpacity="0.10" />
          <stop offset="0.45" stopColor="#f2ebdd" stopOpacity="0.02" />
          <stop offset="1" stopColor="#f2ebdd" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id={`${id}-l`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f0c46a" />
          <stop offset="1" stopColor="#b9862f" />
        </linearGradient>
      </defs>

      <ellipse cx={90} cy={196} rx={62} ry={6} fill="#000" opacity={0.45} />

      {/* glass and what is inside */}
      <g clipPath={`url(#${id}-c)`}>
        <rect x={left} y={top} width={right - left} height={h} fill="#14110d" />
        {layers}
        <rect x={left} y={top} width={right - left} height={h} fill={`url(#${id}-g)`} />
      </g>
      <rect x={left} y={top} width={right - left} height={h} rx={26} fill="none" stroke="#f2ebdd" strokeOpacity={0.55} strokeWidth={2.2}
        strokeDasharray={state === "refunding" ? "7 6" : undefined} />
      <path d={`M${left + 14} ${top + 22} Q${left + 10} ${top + 64} ${left + 15} ${bottom - 22}`} stroke="#fff" strokeOpacity={0.22} strokeWidth={5} fill="none" strokeLinecap="round" />
      <path d={`M${right - 14} ${top + 30} L${right - 14} ${top + 46}`} stroke="#fff" strokeOpacity={0.16} strokeWidth={3} strokeLinecap="round" />

      {/* neck */}
      <rect x={44} y={top - 12} width={92} height={14} rx={5} fill="#1b1712" stroke="#f2ebdd" strokeOpacity={0.45} strokeWidth={1.8} />

      {/* lid */}
      <g transform={opened ? "translate(-6 -22) rotate(-16 90 36)" : undefined}>
        <rect x={38} y={28} width={104} height={18} rx={6} fill={`url(#${id}-l)`} />
        {[52, 64, 76, 88, 100, 112, 124].map((x) => (
          <rect key={x} x={x} y={31} width={2} height={12} rx={1} fill="#7a5a1f" opacity={0.35} />
        ))}
      </g>

      {/* tag on a string */}
      {tag && (
        <g>
          <path d="M136 52 C 150 58, 154 70, 150 84" stroke="#d8c7a3" strokeWidth={1.2} fill="none" />
          <g transform="rotate(7 146 100)">
            <rect x={110} y={84} width={68} height={34} rx={4} fill="#efe4cf" />
            <circle cx={116} cy={90} r={2} fill="#14110d" />
            <text x={145} y={99} textAnchor="middle" fontSize={8} fill="#2a241b" fontFamily="var(--font-fraunces), Georgia, serif">{tag.to.length > 15 ? tag.to.slice(0, 14) + "…" : tag.to}</text>
            <text x={145} y={111} textAnchor="middle" fontSize={7} fill="#6b5f4b" fontFamily="var(--font-geist-mono), monospace">{tag.date}</text>
          </g>
        </g>
      )}
    </svg>
  );
}
