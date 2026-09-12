import { useMemo } from "react";

const N = 21;

/* Decorative mock UPI QR — deterministic pseudo-random modules with real
   finder squares. It is NOT a scannable code (badged MOCK); a real provider
   replaces this component. */
export function MockUpiQr({ seed, size = 192 }: { seed: string; size?: number }) {
  const modules = useMemo(() => {
    let h = 2166136261;
    for (const ch of seed) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    const rand = () => {
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      h = Math.imul(h ^ (h >>> 13), 3266489917);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
    const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!inFinder(x, y) && rand() > 0.52) cells.push({ x, y });
      }
    }
    return cells;
  }, [seed]);

  const cell = size / N;
  const finder = (fx: number, fy: number) => (
    <g key={`${String(fx)}-${String(fy)}`}>
      <rect x={fx * cell} y={fy * cell} width={7 * cell} height={7 * cell} fill="#2a190b" />
      <rect x={(fx + 1) * cell} y={(fy + 1) * cell} width={5 * cell} height={5 * cell} fill="#ffffff" />
      <rect x={(fx + 2) * cell} y={(fy + 2) * cell} width={3 * cell} height={3 * cell} fill="#2a190b" />
    </g>
  );

  return (
    <div
      role="img"
      aria-label="Mock UPI QR code for demonstration only — not scannable"
      className="relative overflow-hidden rounded-2xl border border-border bg-white p-3"
      style={{ width: size + 24, height: size + 56 }}
    >
      <svg width={size} height={size} aria-hidden>
        {modules.map((m) => (
          <rect
            key={`${String(m.x)}-${String(m.y)}`}
            x={m.x * cell}
            y={m.y * cell}
            width={cell}
            height={cell}
            fill="#2a190b"
          />
        ))}
        {finder(0, 0)}
        {finder(N - 7, 0)}
        {finder(0, N - 7)}
      </svg>
      <p className="type-status mt-2 w-fit rounded-full bg-espresso-700 px-3 py-1 text-amber-50">Mock · demo only</p>
    </div>
  );
}
