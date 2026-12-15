import { useEffect, useRef } from 'react';
import { cx } from '@/lib/utils';

/* A dawn sky as a few hundred soft squares: night indigo at the top, a violet
   middle, and the warm band where the sun is about to come up. Drawn once into
   a tiny canvas and stretched, so the squares stay crisp in the bitmap and the
   CSS blur turns them into the soft pixel haze behind the page. */

const STOPS: [number, [number, number, number]][] = [
  [0, [20, 22, 46]],
  [0.38, [38, 34, 72]],
  [0.6, [88, 58, 96]],
  [0.74, [196, 112, 104]],
  [0.82, [236, 160, 110]],
  [0.9, [92, 62, 82]],
  [1, [26, 24, 44]],
];

function sky(t: number): [number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i]!;
    const [a, ca] = STOPS[i - 1]!;
    if (t <= b) {
      const k = (t - a) / (b - a);
      return [0, 1, 2].map((j) => ca[j]! + (cb[j]! - ca[j]!) * k) as [number, number, number];
    }
  }
  return STOPS[STOPS.length - 1]![1];
}

export function PixelSky({ className, cols = 44 }: { className?: string; cols?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const W = cols;
    const H = Math.round(cols * 0.62);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let seed = 20261212;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [r, g, b] = sky(y / (H - 1));
        /* The sun, a little right of centre, just under the horizon band. */
        const dx = (x / W - 0.64) * 1.7;
        const dy = y / H - 0.8;
        const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 0.42) ** 2;
        const n = 0.9 + rnd() * 0.2;
        ctx.fillStyle = `rgb(${Math.min(255, (r + glow * 70) * n)},${Math.min(255, (g + glow * 48) * n)},${Math.min(255, (b + glow * 20) * n)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, [cols]);

  return <canvas ref={ref} aria-hidden="true" className={cx('pixel-sky', className)} />;
}
