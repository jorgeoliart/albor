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

function buildMultiTaperedPath(
  segments: readonly (readonly [Pt, Pt, Pt, Pt])[],
  startWidth: number,
  endWidth: number,
  stepsPerSeg = 36,
): string {
  const left: Pt[] = [];
  const right: Pt[] = [];
  const totalSegs = segments.length;

  segments.forEach((seg, sIdx) => {
    const [p0, p1, p2, p3] = seg;
    const startI = sIdx === 0 ? 0 : 1;
    for (let i = startI; i <= stepsPerSeg; i += 1) {
      const localT = i / stepsPerSeg;
      const globalT = (sIdx + localT) / totalSegs;
      const [x, y] = cubicPoint(p0, p1, p2, p3, localT);
      const [tx, ty] = cubicTangent(p0, p1, p2, p3, localT);
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const half = (startWidth + (endWidth - startWidth) * globalT) / 2;
      left.push([x + nx * half, y + ny * half]);
      right.push([x - nx * half, y - ny * half]);
    }
  });

  const fmt = (p: Pt) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  return `${left.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p)}`).join(' ')} ${right
    .reverse()
    .map((p) => `L${fmt(p)}`)
    .join(' ')} Z`;
}

interface WaveEmblemProps {
  className?: string;
  compact?: boolean;
}

/**
 * Emblema abstracto de 3 líneas paralelas en onda (inspirado en las curvas
 * exactas de Sirene). Adaptado aquí a la onda de señal/audio Hi-Fi.
 */
export function NouveauWaveEmblem({ className = '', compact = false }: WaveEmblemProps) {
  const paths = useMemo(() => {
    const waveSpecs = [
      { dy: 0, startW: 4.1, endW: 1.9, color: 'var(--nv-line)', hasCurl: true },
      { dy: 11, startW: 2.3, endW: 0.75, color: 'var(--nv-copper)', hasCurl: false },
      { dy: 22, startW: 1.7, endW: 0.45, color: 'var(--nv-line-soft)', hasCurl: false },
    ];

    return waveSpecs.map((spec) => {
      const seg1: readonly [Pt, Pt, Pt, Pt] = [
        [132, 92 + spec.dy],
        [170, 30 + spec.dy],
        [214, 40 + spec.dy],
        [232, 72 + spec.dy],
      ];
      const seg2: readonly [Pt, Pt, Pt, Pt] = [
        [232, 72 + spec.dy],
        [250, 104 + spec.dy],
        [292, 100 + spec.dy],
        [306, 64 + spec.dy],
      ];
      const d = buildMultiTaperedPath([seg1, seg2], spec.startW, spec.endW, 34);
      const curl = spec.hasCurl
        ? buildTaperedCubicPath(
            [306, 64],
            [314, 44],
            [292, 36],
            [287, 51],
            1.9,
            0.55,
            26,
          )
        : null;
      return { ...spec, d, curl };
    });
  }, []);

  return (
    <svg
      viewBox="122 24 198 106"
      fill="none"
      aria-hidden="true"
      className={className}
      width={compact ? 42 : 172}
      height={compact ? 22 : 92}
    >
      {paths.map((p, idx) => (
        <g key={idx}>
          <path d={p.d} fill={p.color} />
          {p.curl && <path d={p.curl} fill={p.color} />}
        </g>
      ))}
    </svg>
  );
}

interface ArchFrameProps {
  children: ReactNode;
  className?: string;
}

function buildArchPath(
  w: number,
  h: number,
  inset: number,
  archH: number,
  chamfer: number,
): string {
  const x0 = inset;
  const x1 = w - inset;
  const yTop = inset;
  const yBottom = h - inset;
  const ySpring = yTop + archH;
  const rx = (x1 - x0) / 2;
  const ry = archH;

  return [
    `M ${x0.toFixed(1)} ${(yBottom - chamfer).toFixed(1)}`,
    `L ${x0.toFixed(1)} ${ySpring.toFixed(1)}`,
    `A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${ySpring.toFixed(1)}`,
    `L ${x1.toFixed(1)} ${(yBottom - chamfer).toFixed(1)}`,
    `L ${(x1 - chamfer).toFixed(1)} ${yBottom.toFixed(1)}`,
    `L ${(x0 + chamfer).toFixed(1)} ${yBottom.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * Marco en medio punto arriba y esquinas cortadas abajo, con doble filete
 * (línea principal + filete cobre interior) y una curva larga asimétrica
 * "coup de fouet" a la izquierda con respuesta breve abajo a la derecha.
 */
export function NouveauArchFrame({ children, className = '' }: ArchFrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 460, h: 680 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geometry = useMemo(() => {
    const { w, h } = size;
    const outerInset = 10;
    const innerInset = 17;
    const rxOuter = (w - outerInset * 2) / 2;
    // Arco elegante: en tarjetas angostas mantiene proporción clásica 0.78r; en anchas se limita para equilibrio visual.
    const archH = Math.min(rxOuter * 0.78, Math.max(96, h * 0.24));
    const innerArchH = Math.max(archH - 7, 84);
    const chamferOuter = Math.min(18, Math.max(12, w * 0.032));
    const chamferInner = Math.max(8, chamferOuter - 4);

    const outerPath = buildArchPath(w, h, outerInset, archH, chamferOuter);
    const innerPath = buildArchPath(w, h, innerInset, innerArchH, chamferInner);

    // Curva larga asimétrica izquierda (coup de fouet) que se afina en ambas puntas
    const leftYStart = Math.max(archH + 54, h * 0.43);
    const leftCurve = buildMultiTaperedPath(
      [
        [
          [33, leftYStart],
          [44, leftYStart + (h - leftYStart) * 0.28],
          [16, leftYStart + (h - leftYStart) * 0.62],
          [30, h - 36],
        ],
        [
          [30, h - 36],
          [41, h - 13],
          [78, h - 11],
          [148, h - 10],
        ],
      ],
      0.55,
      2.1,
      28,
    );

    // Respuesta cobre fina en el borde inferior izquierdo
    const leftCopper = buildTaperedCubicPath(
      [25, h - 78],
      [34, h - 22],
      [62, h - 14],
      [118, h - 12],
      0.45,
      1.6,
      24,
    );

    // Respuesta breve opuesta abajo a la derecha
    const rightCopper = buildTaperedCubicPath(
      [w - 118, h - 13],
      [w - 58, h - 17],
      [w - 30, h - 34],
      [w - 22, h - 68],
      0.4,
      1.55,
      24,
    );

    return { outerPath, innerPath, leftCurve, leftCopper, rightCopper };
  }, [size]);

  return (
    <div
      ref={containerRef}
      className={`relative bg-transparent ${className}`}
    >
      <svg
        width={size.w}
        height={size.h}
        viewBox={`0 0 ${size.w} ${size.h}`}
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d={geometry.outerPath}
          fill="var(--nv-surface)"
          stroke="var(--nv-line)"
          strokeWidth={1.8}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={geometry.innerPath}
          stroke="var(--nv-copper)"
          strokeWidth={0.9}
          strokeOpacity={0.92}
        />
        <path d={geometry.leftCurve} fill="var(--nv-line)" fillOpacity={0.85} />
        <path d={geometry.leftCopper} fill="var(--nv-copper)" fillOpacity={0.85} />
        <path d={geometry.rightCopper} fill="var(--nv-copper)" fillOpacity={0.85} />
      </svg>

      <div className="relative z-10">{children}</div>
    </div>
  );
}

/**
 * Panel horizontal de ancho completo adaptado a consola de escritorio:
 * conserva la estética nouveau (filete cobre interior, esquinas cortadas
 * sutiles y dos curvas asimétricas "coup de fouet" en los bordes) sin
 * encerrar el contenido en un arco angosto vertical.
 */
export function NouveauWidePanel({ children, className = '' }: ArchFrameProps) {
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
