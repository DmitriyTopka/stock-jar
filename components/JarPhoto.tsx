"use client";
// The jar as a photograph (generated once, empty) with the coins laid in by
// code. The photo gives the look; the code gives the truth: exactly one coin
// per contribution read from the contract, nothing added for decoration.
//
// Layers, back to front: jar photo, coins (clipped to the inside of the
// glass, slightly veiled so they sit behind it), a copy of the paper tag so it
// stays in front of the coins, then the name and date written on the tag.
// The whole jar floats and tilts toward your finger or mouse; no WebGL needed.

import { useEffect, useMemo, useRef, useState } from "react";
import type { JarCoin } from "@/lib/jarItems";

type State = "collecting" | "opened" | "refunding";

// Photo is 1100 x 1366. Everything below is in percent of that frame.
const W = 1100, H = 1366;
const px = (x: number) => `${(x / W) * 100}%`;
const py = (y: number) => `${(y / H) * 100}%`;
// Inside of the glass: floor ellipse centre and half-axes, and the clip box.
const FLOOR = { cx: 552, cy: 1085, rx: 200, ry: 44 };
const CLIP = "inset(32% 27.6% 12.6% 28.2% round 7% 7% 14% 14%)";
// The paper tag, as a polygon, so a copy of it can sit in front of the coins.
const TAG = "polygon(63.1% 40.6%, 67.4% 35.1%, 72.8% 34.6%, 78.2% 38.1%, 85.5% 61.5%, 70.5% 65%)";
const SLOT = { x: 552, y: 286 };

// Where coin i of n lies: a loose heap on the floor, rows filled back to
// front, then the next layer a little higher. Deterministic, so the same jar
// always looks the same.
function heap(n: number) {
  const w = n > 24 ? 110 : n > 10 ? 140 : n > 4 ? 175 : 210;   // coin width in photo px
  const perRow = Math.max(1, Math.floor((FLOOR.rx * 2 + w * 0.1) / (w * 0.78)));
  const rows = 3;
  const perLayer = perRow * rows;
  const out: { x: number; y: number; w: number; rot: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const layer = Math.floor(i / perLayer);
    const k = i % perLayer;
    // fill the front row first so the first coins are in plain sight
    const row = rows - 1 - Math.floor(k / perRow);   // 2 = front
    const col = k % perRow;
    const inLayer = Math.min(perLayer, n - layer * perLayer);
    const rowCount = Math.min(perRow, inLayer - Math.floor(k / perRow) * perRow);
    const s = Math.sin((i + 1) * 91.7) * 1000;
    const r = (m: number) => (Math.sin(s * m) + 1) / 2;
    const rowY = FLOOR.cy - FLOOR.ry * 0.9 + row * FLOOR.ry * 0.75;
    const step = w * 0.78;
    const x = FLOOR.cx + (col - (rowCount - 1) / 2) * step + (r(1) - 0.5) * w * 0.18 + (layer % 2 ? w * 0.25 : 0);
    const y = rowY - layer * w * 0.15 - r(2) * w * 0.04;
    out.push({ x, y, w: w * (0.95 + r(3) * 0.08), rot: (r(4) - 0.5) * 22, z: layer * 10 + row });
  }
  return { out, w };
}

export default function JarPhoto({ coins, state, ticker, tag, onPick }: {
  coins: JarCoin[];
  state: State;
  ticker: string;
  tag: { to: string; date: string };
  onPick?: (c: JarCoin | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [reduce, setReduce] = useState(false);
  // Coins that arrived after the first paint fall in through the slot.
  const seen = useRef<Set<number> | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());

  useEffect(() => { setReduce(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false); }, []);
  useEffect(() => {
    const ids = coins.map((c) => c.index);
    // Coins already in the jar when the page loads just lie there; only coins
    // that arrive while the page is open fall in.
    if (seen.current === null) { if (ids.length) seen.current = new Set(ids); return; }
    const added = ids.filter((i) => !seen.current!.has(i));
    added.forEach((i) => seen.current!.add(i));
    if (added.length) setFresh((f) => new Set([...f, ...added]));
  }, [coins]);

  const { out } = useMemo(() => heap(coins.length), [coins.length]);
  const order = useMemo(() => coins.map((c, i) => ({ c, p: out[i], i })).sort((a, b) => a.p.z - b.p.z || a.p.y - b.p.y), [coins, out]);
  const opened = state === "opened";

  const onMove = (e: React.PointerEvent) => {
    if (reduce) return;
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ x: -ny * 10, y: nx * 16 });
  };

  return (
    <div ref={box} className="jarphoto" onPointerMove={onMove} onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      onClick={() => onPick?.(null)}
      style={{ position: "relative", width: "100%", aspectRatio: `${W} / ${H}`, perspective: 1100, overflow: "hidden", touchAction: "pan-y" }}>
      {/* light behind the jar */}
      <div aria-hidden className="jp-rays" />
      <div aria-hidden className="jp-sparks">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${5 + (i % 5)}s` }} />)}</div>

      <div className={reduce ? "" : "jp-float"} style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transition: "transform 0.5s cubic-bezier(.2,.8,.2,1)", transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
          {/* 1. the jar photo */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/jar/jar-empty.webp" alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", userSelect: "none" }} />

          {/* 2. coins, one per contribution */}
          <div style={{ position: "absolute", inset: 0, clipPath: CLIP }}>
            {order.map(({ c, p }) => {
              const falling = fresh.has(c.index);
              const leaving = opened;
              return (
                <button key={c.index} type="button" aria-label={`Contribution ${c.index + 1}`}
                  onClick={(e) => { e.stopPropagation(); onPick?.(c); }}
                  className={falling ? "jp-drop" : leaving ? "jp-rise" : ""}
                  style={{
                    position: "absolute", left: px(p.x - p.w / 2), top: py(p.y - p.w * 0.36), width: px(p.w),
                    aspectRatio: "256 / 182", padding: 0, border: 0, background: "none", cursor: "pointer", containerType: "inline-size",
                    transform: `rotate(${p.rot}deg)`,
                    ["--fromx" as string]: px(SLOT.x - p.x), ["--fromy" as string]: py(SLOT.y - p.y),
                  }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/jar/coin.webp" alt="" draggable={false} style={{ width: "100%", height: "100%", display: "block", filter: "drop-shadow(0 3px 3px rgba(80,55,20,.35))" }} />
                  <span style={{ position: "absolute", left: 0, right: 0, top: "33%", textAlign: "center", fontFamily: "Georgia, serif", fontWeight: 700, fontSize: "22cqw", color: "#7a5418", textShadow: "0 1px 0 rgba(255,240,200,.6)", transform: "scaleY(.72)" }}>{ticker}</span>
                  <span style={{ position: "absolute", left: "8%", right: "8%", top: "6%", bottom: "26%", borderRadius: "50%", boxShadow: `inset 0 0 0 2px ${c.color}`, opacity: 0.85 }} />
                </button>
              );
            })}
            {/* the glass veil: makes the coins sit behind the glass */}
            <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(90deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 14%, rgba(255,255,255,0) 86%, rgba(255,255,255,.18) 100%)" }} />
          </div>

          {/* 3. the tag stays in front of the coins */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/jar/jar-empty.webp" alt="" aria-hidden draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", clipPath: TAG, pointerEvents: "none" }} />
          <div aria-hidden style={{ position: "absolute", left: px(735), top: py(585), width: px(150), transform: "rotate(-13.5deg)", transformOrigin: "left top", textAlign: "center", color: "#2a241b", pointerEvents: "none", containerType: "inline-size" }}>
            <div style={{ fontFamily: "var(--font-fraunces), Georgia, serif", fontStyle: "italic", fontSize: "17cqw", lineHeight: 1.08, overflowWrap: "anywhere" }}>For {tag.to.length > 14 ? tag.to.slice(0, 13) + "…" : tag.to}</div>
            <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontSize: "11.5cqw", color: "#7a6a52", marginTop: "6cqw" }}>{tag.date}</div>
          </div>

          {/* the slot glows when the jar is waiting for its first coin or a coin is falling */}
          {(coins.length === 0 || fresh.size > 0) && state === "collecting" && <div aria-hidden className="jp-slot" style={{ left: px(SLOT.x - 95), top: py(SLOT.y - 8), width: px(190), height: py(16) }} />}
          {opened && <div aria-hidden className="jp-burst" style={{ left: px(SLOT.x), top: py(SLOT.y) }} />}
        </div>
      </div>
    </div>
  );
}
