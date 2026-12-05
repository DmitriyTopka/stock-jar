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
import { useT } from "@/lib/i18n";

type State = "collecting" | "opened" | "refunding";

import { W, H, CLIP, TAG, SLOT, heap, px, py } from "@/lib/jarLayout";

// Paper tag in the 1100x1366 photos: body centre below the hole, long axis tilted
// ~14.5deg (bottom to the right). Text reads top-to-bottom along that axis, always in English.
const TAG_TEXT = { cx: 820, cy: 712, cyOpened: 802, len: 315, angle: 75.5 };

// The opened jar is also cut out of its background.
const cutOpened = true;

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
  const { t } = useT();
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
  // The jar is cut out of its background, so only the jar floats and tilts;
  // the light behind it stays put.
  const jarSrc = opened ? (cutOpened ? "/jar/jar-opened-cut.webp" : "/jar/jar-opened.webp") : "/jar/jar-empty-cut.webp";
  const coinSrc = ["AAPL", "NVDA", "META", "GOOGL"].includes(ticker) ? `/jar/coin-${ticker}.webp` : "/jar/coin.webp";

  const onMove = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== "mouse") return;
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
      {/* light behind the jar: it stays where it is, only the jar moves */}
      <div aria-hidden className="jp-glow" />
      <div aria-hidden className={reduce ? "jp-shadow" : "jp-shadow jp-shadow-anim"} />
      <div aria-hidden className="jp-sparks">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${5 + (i % 5)}s` }} />)}</div>

      <div className={reduce ? "" : "jp-float"} style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transition: "transform 0.5s cubic-bezier(.2,.8,.2,1)", transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
          {/* 1. the jar photo */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={jarSrc} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", userSelect: "none" }} />

          {/* 2. coins, one per contribution */}
          {!opened && <div style={{ position: "absolute", inset: 0, clipPath: CLIP }}>
            {order.map(({ c, p }) => {
              const falling = fresh.has(c.index);
              const leaving = opened;
              return (
                <button key={c.index} type="button" aria-label={t("Contribution {n}", { n: c.index + 1 })}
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
          {/* the front of the glass again, faintly, so its reflections sit over the coins */}
          {!opened && <img src={jarSrc} alt="" aria-hidden draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", clipPath: CLIP, opacity: 0.32, pointerEvents: "none" }} />}
          <img src={jarSrc} alt="" aria-hidden draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", clipPath: TAG, pointerEvents: "none" }} />
          {/* Text written along the tag's long side, centred on the paper below the hole.
              The tag hangs ~90px lower in the opened-jar photo, so the centre moves with it. */}
          <div aria-hidden style={{ position: "absolute", left: px(TAG_TEXT.cx), top: py(opened ? TAG_TEXT.cyOpened : TAG_TEXT.cy), width: px(TAG_TEXT.len), transform: `translate(-50%, -50%) rotate(${TAG_TEXT.angle}deg)`, transformOrigin: "center", textAlign: "center", color: "#2a241b", pointerEvents: "none", containerType: "inline-size" }}>
            <div style={{ fontFamily: "var(--font-geist), sans-serif", fontStyle: "italic", fontSize: "11.5cqw", lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{"For " + (tag.to.length > 18 ? tag.to.slice(0, 17) + "…" : tag.to)}</div>
            <div style={{ fontFamily: "var(--font-geist), sans-serif", fontSize: "8cqw", color: "#7a6a52", marginTop: "3cqw", whiteSpace: "nowrap" }}>{tag.date}</div>
          </div>

          {/* the slot glows when the jar is waiting for its first coin or a coin is falling */}
          {(coins.length === 0 || fresh.size > 0) && state === "collecting" && <div aria-hidden className="jp-slot" style={{ left: px(SLOT.x - 95), top: py(SLOT.y - 8), width: px(190), height: py(16) }} />}
          {opened && <div aria-hidden className="jp-burst" style={{ left: px(SLOT.x - 20), top: py(SLOT.y - 40) }} />}
        </div>
      </div>
    </div>
  );
}
