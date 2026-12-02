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

import { W, H, CLIP, TAG, SLOT, heap, px, py } from "@/lib/jarLayout";

export default function JarPhoto({ coins, state, ticker, tag, onPick, returning = 0, ready = true }: {
  coins: JarCoin[];
  // False while the contributions are still loading.
  ready?: boolean;
  // Illustration only: how many coins to show flying back out (home page).
  returning?: number;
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
    if (!ready) return;
    if (seen.current === null) { seen.current = new Set(ids); return; }
    const added = ids.filter((i) => !seen.current!.has(i));
    added.forEach((i) => seen.current!.add(i));
    if (added.length) setFresh((f) => new Set([...f, ...added]));
  }, [coins, ready]);

  const { out } = useMemo(() => heap(coins.length), [coins.length]);
  const order = useMemo(() => coins.map((c, i) => ({ c, p: out[i], i })).sort((a, b) => a.p.z - b.p.z || a.p.y - b.p.y), [coins, out]);
  const opened = state === "opened";
  // Each stock has its own coin, generated once: its colours and its ticker,
  // never a company logo.
  const coinSrc = ["AAPL", "NVDA", "META", "GOOGL"].includes(ticker) ? `/jar/coin-${ticker}.webp` : "/jar/coin.webp";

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
          <img src={opened ? "/jar/jar-opened.webp" : "/jar/jar-empty.webp"} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", userSelect: "none" }} />

          {/* 2. coins, one per contribution */}
          {!opened && <div style={{ position: "absolute", inset: 0, clipPath: CLIP }}>
            {order.map(({ c, p }) => {
              const falling = fresh.has(c.index);
              const leaving = opened;
              return (
                <button key={c.index} type="button" aria-label={`Contribution ${c.index + 1}`}
                  onClick={(e) => { e.stopPropagation(); onPick?.(c); }}
                  className={falling ? "jp-drop" : leaving ? "jp-rise" : ""}
                  style={{
                    position: "absolute", left: px(p.x - p.w / 2), top: py(p.y - p.w * 0.36), width: px(p.w),
                    aspectRatio: "320 / 224", padding: 0, border: 0, background: "none", cursor: "pointer", containerType: "inline-size",
                    transform: `rotate(${p.rot}deg)`,
                    ["--fromx" as string]: px(SLOT.x - p.x), ["--fromy" as string]: py(SLOT.y - p.y),
                  }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coinSrc} alt="" draggable={false} style={{ width: "100%", height: "100%", display: "block", filter: "drop-shadow(0 3px 3px rgba(80,55,20,.35))" }} />
</button>
              );
            })}
            {/* the glass veil: makes the coins sit behind the glass */}
            <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(90deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 14%, rgba(255,255,255,0) 86%, rgba(255,255,255,.18) 100%)" }} />
          </div>}

          {/* coins on their way back to the people who put them in */}
          {returning > 0 && Array.from({ length: returning }, (_, i) => {
            const ang = (i - (returning - 1) / 2) * 0.55;
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`r${i}`} src={coinSrc} alt="" aria-hidden className="jp-return"
                style={{ position: "absolute", width: px(150), left: px(SLOT.x - 75 + Math.sin(ang) * 300), top: py(SLOT.y - 140 - Math.cos(ang) * 90), transform: `rotate(${ang * 30}deg)`, animationDelay: `${i * 0.35}s`, filter: "drop-shadow(0 4px 6px rgba(80,55,20,.3))" }} />
            );
          })}

          {/* 3. the tag stays in front of the coins */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={opened ? "/jar/jar-opened.webp" : "/jar/jar-empty.webp"} alt="" aria-hidden draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", clipPath: TAG, pointerEvents: "none" }} />
          <div aria-hidden style={{ position: "absolute", left: px(735), top: py(585), width: px(150), transform: "rotate(-13.5deg)", transformOrigin: "left top", textAlign: "center", color: "#2a241b", pointerEvents: "none", containerType: "inline-size" }}>
            <div style={{ fontFamily: "var(--font-fraunces), Georgia, serif", fontStyle: "italic", fontSize: "17cqw", lineHeight: 1.08, overflowWrap: "anywhere" }}>For {tag.to.length > 14 ? tag.to.slice(0, 13) + "…" : tag.to}</div>
            <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontSize: "11.5cqw", color: "#7a6a52", marginTop: "6cqw" }}>{tag.date}</div>
          </div>

          {/* the slot glows when the jar is waiting for its first coin or a coin is falling */}
          {(coins.length === 0 || fresh.size > 0) && state === "collecting" && <div aria-hidden className="jp-slot" style={{ left: px(SLOT.x - 95), top: py(SLOT.y - 8), width: px(190), height: py(16) }} />}
          {opened && <div aria-hidden className="jp-burst" style={{ left: px(SLOT.x - 20), top: py(SLOT.y - 40) }} />}
        </div>
      </div>
    </div>
  );
}
