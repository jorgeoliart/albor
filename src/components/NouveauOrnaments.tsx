import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

type Pt = readonly [number, number];

function cubicPoint(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const x =
    mt * mt * mt * p0[0] +
    3 * mt * mt * t * p1[0] +
    3 * mt * t * t * p2[0] +
    t * t * t * p3[0];
  const y =
    mt * mt * mt * p0[1] +
    3 * mt * mt * t * p1[1] +
    3 * mt * t * t * p2[1] +
    t * t * t * p3[1];
  return [x, y];
}

function cubicTangent(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const x =
    3 * mt * mt * (p1[0] - p0[0]) +
    6 * mt * t * (p2[0] - p1[0]) +
    3 * t * t * (p3[0] - p2[0]);
  const y =
    3 * mt * mt * (p1[1] - p0[1]) +
    6 * mt * t * (p2[1] - p1[1]) +
    3 * t * t * (p3[1] - p2[1]);
  return [x, y];
}

/**
 * Generates a filled SVG polygon path representing a tapered "coup de fouet"
 * cubic Bézier stroke. Uses exact perpendicular normals so curves stay crisp
 * in both Medianoche and Claro themes with zero runtime animation.
 */
function buildTaperedCubicPath(
  p0: Pt,
  p1: Pt,
  p2: Pt,
  p3: Pt,
  startWidth: number,
  endWidth: number,
  steps = 44,
): string {
  const left: Pt[] = [];
  const right: Pt[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const [x, y] = cubicPoint(p0, p1, p2, p3, t);
    const [tx, ty] = cubicTangent(p0, p1, p2, p3, t);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const half = (startWidth + (endWidth - startWidth) * t) / 2;
    left.push([x + nx * half, y + ny * half]);
    right.push([x - nx * half, y - ny * half]);
  }

  const fmt = (p: Pt) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const dLeft = left.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p)}`).join(' ');
  const dRight = right
    .reverse()
    .map((p) => `L${fmt(p)}`)
    .join(' ');
  return `${dLeft} ${dRight} Z`;
}

interface WidePanelProps {
  children: ReactNode;
  className?: string;
}

/**
 * Panel horizontal de ancho completo adaptado a consola de escritorio:
 * conserva la estética nouveau (filete cobre interior, esquinas cortadas
 * sutiles y dos curvas asimétricas "coup de fouet" en los bordes) sin
 * encerrar el contenido en un arco angosto vertical.
 */
export function NouveauWidePanel({ children, className = '' }: WidePanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1120, h: 240 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 80 && rect.height > 40) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geom = useMemo(() => {
    const { w, h } = size;
    const cOuter = 16;
    const cInner = 11;
    const o = 1;
    const i = 8;

    const outerPath = [
      `M ${(o + cOuter).toFixed(1)} ${o}`,
      `L ${(w - o - cOuter).toFixed(1)} ${o}`,
      `L ${(w - o).toFixed(1)} ${(o + cOuter).toFixed(1)}`,
      `L ${(w - o).toFixed(1)} ${(h - o - cOuter).toFixed(1)}`,
      `L ${(w - o - cOuter).toFixed(1)} ${(h - o).toFixed(1)}`,
      `L ${(o + cOuter).toFixed(1)} ${(h - o).toFixed(1)}`,
      `L ${o} ${(h - o - cOuter).toFixed(1)}`,
      `L ${o} ${(o + cOuter).toFixed(1)}`,
      'Z',
    ].join(' ');

    const innerPath = [
      `M ${(i + cInner).toFixed(1)} ${i}`,
      `L ${(w - i - cInner).toFixed(1)} ${i}`,
      `L ${(w - i).toFixed(1)} ${(i + cInner).toFixed(1)}`,
      `L ${(w - i).toFixed(1)} ${(h - i - cInner).toFixed(1)}`,
      `L ${(w - i - cInner).toFixed(1)} ${(h - i).toFixed(1)}`,
      `L ${(i + cInner).toFixed(1)} ${(h - i).toFixed(1)}`,
      `L ${i} ${(h - i - cInner).toFixed(1)}`,
      `L ${i} ${(i + cInner).toFixed(1)}`,
      'Z',
    ].join(' ');

    // Curva larga asimétrica horizontal (abajo-izquierda) que se afina en la punta
    const sweepLen = Math.min(360, w * 0.34);
    const leftSweep = buildTaperedCubicPath(
      [14, h - 38],
      [24, h - 10],
      [sweepLen * 0.42, h - 8],
      [sweepLen, h - 8],
      0.55,
      1.9,
      36,
    );

    // Respuesta breve opuesta (arriba-derecha)
    const replyLen = Math.min(180, w * 0.18);
    const rightReply = buildTaperedCubicPath(
      [w - replyLen, 8],
      [w - replyLen * 0.45, 8],
      [w - 22, 11],
      [w - 13, 38],
      0.4,
      1.6,
      26,
    );

    return { outerPath, innerPath, leftSweep, rightReply };
  }, [size]);

  return (
    <div ref={containerRef} className={`relative bg-transparent ${className}`}>
      <svg
        width={size.w}
        height={size.h}
        viewBox={`0 0 ${size.w} ${size.h}`}
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d={geom.outerPath}
          fill="var(--nv-surface)"
          stroke="var(--nv-line)"
          strokeWidth={1.25}
          strokeOpacity={0.75}
        />
        <path
          d={geom.innerPath}
          stroke="var(--nv-copper)"
          strokeWidth={0.85}
          strokeOpacity={0.62}
        />
        <path d={geom.leftSweep} fill="var(--nv-line)" fillOpacity={0.72} />
        <path d={geom.rightReply} fill="var(--nv-copper)" fillOpacity={0.78} />
      </svg>
      <div className="relative z-10">{children}</div>
    </div>
  );
}

interface NouveauMeterBarProps {
  label: string;
  valueText: string;
  statusWord?: string | null;
  percent: number;
  tone: 'ok' | 'copper' | 'accent';
}

/**
 * Medidor delgado de extremos redondos. Cuando cruza un límite cambia al
 * color de acento rosado Y añade una palabra explícita (nunca solo color).
 */
export function NouveauMeterBar({
  label,
  valueText,
  statusWord,
  percent,
  tone,
}: NouveauMeterBarProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const fillColor =
    tone === 'accent'
      ? 'var(--nv-accent)'
      : tone === 'copper'
        ? 'var(--nv-copper)'
        : 'var(--nv-ok)';
  const valueColor =
    tone === 'accent'
      ? 'text-[var(--nv-accent)]'
      : tone === 'copper'
        ? 'text-[var(--nv-copper-text)]'
        : 'text-[var(--nv-ok)]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13.5px] font-medium text-[var(--nv-ink)]">
          {label}
        </span>
        <span
          className={`font-sans text-[13px] font-semibold tabular-nums whitespace-nowrap ${valueColor}`}
        >
          {valueText}
          {statusWord ? ` · ${statusWord}` : ''}
        </span>
      </div>
      <div className="h-[10px] w-full rounded-full bg-[var(--nv-track)] border border-[var(--nv-border)]/70 overflow-hidden p-[1px]">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{
            width: `${clamped}%`,
            backgroundColor: fillColor,
            minWidth: clamped > 0 ? '8px' : '0px',
          }}
        />
      </div>
    </div>
  );
}
