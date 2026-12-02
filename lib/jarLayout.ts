// Where things sit on the generated jar photo (1100 x 1366), shared by the
// page and by the link preview so both show the very same jar.

// Photo is 1100 x 1366. Everything below is in percent of that frame.
export const W = 1100, H = 1366;
export const px = (x: number) => `${(x / W) * 100}%`;
export const py = (y: number) => `${(y / H) * 100}%`;
// Inside of the glass: floor ellipse centre and half-axes, and the clip box.
export const FLOOR = { cx: 552, cy: 1085, rx: 200, ry: 44 };
export const CLIP = "inset(32% 27.6% 12.6% 28.2% round 7% 7% 14% 14%)";
// The paper tag, as a polygon, so a copy of it can sit in front of the coins.
export const TAG = "polygon(63.1% 40.6%, 67.4% 35.1%, 72.8% 34.6%, 78.2% 38.1%, 85.5% 61.5%, 70.5% 65%)";
export const SLOT = { x: 552, y: 286 };

// Where coin i of n lies: a loose heap on the floor, rows filled back to
// front, then the next layer a little higher. Deterministic, so the same jar
// always looks the same.
export function heap(n: number) {
  // Coins lie in stacks on the floor, like coins really pile up: every coin
  // stays visible as a rim in its stack, so the count can be read off.
  const w = n > 30 ? 120 : n > 12 ? 150 : 185;    // coin width in photo px
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  const step = w * 0.1;                             // height of one coin in a stack
  const out: { x: number; y: number; w: number; rot: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const col = i % cols;
    const level = Math.floor(i / cols);
    const s = Math.sin((i + 1) * 91.7) * 1000;
    const r = (m: number) => (Math.sin(s * m) + 1) / 2;
    const spread = cols === 1 ? 0 : (FLOOR.rx * 2 - w * 0.95) / (cols - 1);
    const x = FLOOR.cx + (col - (cols - 1) / 2) * spread + (r(1) - 0.5) * w * 0.1;
    const y = FLOOR.cy + (col === 1 ? -FLOOR.ry * 0.5 : FLOOR.ry * 0.15) - level * step + (r(2) - 0.5) * 3;
    out.push({ x, y, w, rot: (r(4) - 0.5) * 8, z: level * 10 + (col === 1 ? 0 : 1) });
  }
  return { out, w };
}

