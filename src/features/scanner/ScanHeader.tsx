import { AlertTriangle, ChevronRight, CircleCheck, Info, type LucideIcon } from 'lucide-react';
import type { HeaderDrawing, HeaderTone, ScanHeader } from '../../engine/scanHeaders';
import type { ScanChipId, ScanTone } from '../../engine/scanStatus';

const TONE: Record<ScanTone, { box: string; ink: string; Icon: LucideIcon }> = {
  bad: { box: 'border-bad bg-bad/10', ink: 'text-bad', Icon: AlertTriangle },
  warn: { box: 'border-warn bg-warn/10', ink: 'text-warn', Icon: AlertTriangle },
  good: { box: 'border-good bg-good/10', ink: 'text-good', Icon: CircleCheck },
  info: { box: 'border-info bg-info/10', ink: 'text-info', Icon: Info },
  none: { box: 'border-neutral-600 bg-white/[0.04]', ink: 'text-neutral-500', Icon: Info },
};

const FIGURE_INK = { good: 'text-good', warn: 'text-warn', bad: 'text-bad' } as const;

export const REPORT_NAME: Record<ScanChipId, string> = { wod: 'WOD', movimientos: 'Movimientos', fuerza: 'Fuerza', recuperacion: 'Recuperación', nivel: 'Nivel' };

const FILL: Record<HeaderTone, string> = { good: 'fill-good', warn: 'fill-warn', bad: 'fill-bad', none: 'fill-neutral-600' };
const STROKE: Record<HeaderTone, string> = { good: 'stroke-good', warn: 'stroke-warn', bad: 'stroke-bad', none: 'stroke-neutral-600' };

/** El dibujo pequeño de la cabecera: 74 × 42, según el informe. */
function Drawing({ drawing }: { drawing: HeaderDrawing }) {
  const box = { width: 74, height: 42, viewBox: '0 0 74 42', className: 'w-[74px] shrink-0', 'aria-hidden': true } as const;
  if (drawing.kind === 'ring') {
    const total = drawing.parts.reduce((s, p) => s + p.n, 0);
    if (total === 0) return null;
    const c = 2 * Math.PI * 15;
    let offset = 0;
    return (
      <svg {...box}>
        <circle cx="37" cy="21" r="15" fill="none" strokeWidth="8" className="stroke-white/10" />
        {drawing.parts.map((p, i) => {
          const len = (c * p.n) / total;
          const el = <circle key={i} cx="37" cy="21" r="15" fill="none" strokeWidth="8" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 37 21)" className={STROKE[p.tone]} />;
          offset += len;
          return el;
        })}
      </svg>
    );
  }
  if (drawing.kind === 'bars') {
    return (
      <svg {...box}>
        {drawing.rows.map((row, r) => {
          const total = Math.max(1, row.reduce((s, p) => s + p.n, 0));
          let x = 0;
          return (
            <g key={r}>
              <rect x="0" y={4 + r * 13} width="74" height="8" rx="4" className="fill-white/10" />
              {row.map((p, i) => {
                const w = (74 * p.n) / total;
                const el = <rect key={i} x={x} y={4 + r * 13} width={Math.max(0, w - 1)} height="8" rx="2" className={FILL[p.tone]} />;
                x += w;
                return el;
              })}
            </g>
          );
        })}
      </svg>
    );
  }
  if (drawing.kind === 'line') {
    const { values } = drawing;
    const min = Math.min(...values);
    const max = Math.max(...values);
    // Una diferencia de un kilo no es una subida: la curva no estira menos del 5 % del valor hasta el alto del dibujo.
    const half = Math.max(max - min, max * 0.05) / 2;
    const mid = (max + min) / 2;
    const x = (i: number) => (values.length === 1 ? 70 : 3 + (68 * i) / (values.length - 1));
    const y = (v: number) => 21 - (15 * (v - mid)) / half;
    return (
      <svg {...box}>
        {values.length > 1 && <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className={STROKE[drawing.tone]} />}
        <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="3" className={FILL[drawing.tone]} />
      </svg>
    );
  }
  if (drawing.kind === 'columns') {
    const n = drawing.values.length;
    const w = 74 / n;
    return (
      <svg {...box}>
        {drawing.values.map((v, i) =>
          v.value === null ? (
            <rect key={i} x={i * w + 1} y="38" width={Math.max(1, w - 2)} height="3" rx="1.5" className="fill-white/10" />
          ) : (
            <rect key={i} x={i * w + 1} y={40 - Math.max(3, (36 * v.value) / 100)} width={Math.max(1, w - 2)} height={Math.max(3, (36 * v.value) / 100)} rx="2" className={FILL[v.tone]} />
          ),
        )}
      </svg>
    );
  }
  const n = drawing.values.length;
  const pt = (i: number, f: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return `${(37 + 19 * f * Math.cos(a)).toFixed(1)},${(21 + 19 * f * Math.sin(a)).toFixed(1)}`;
  };
  return (
    <svg {...box}>
      <polygon points={drawing.values.map((_, i) => pt(i, 1)).join(' ')} fill="none" strokeWidth="1" className="stroke-white/15" />
      <polygon points={drawing.values.map((v, i) => pt(i, v === null ? 0 : Math.max(0, Math.min(100, v)) / 100)).join(' ')} strokeWidth="1.6" strokeLinejoin="round" className="fill-info/25 stroke-info" />
    </svg>
  );
}

/**
 * La cabecera de un informe del Escáner: la frase con su color, tres cifras y un dibujo pequeño. Con `onOpen` es un botón (la pantalla global, con el nombre del
 * informe y una flecha); sin él es la cabecera fija de dentro del informe.
 */
export function ScanHeaderCard({ header, onOpen }: { header: ScanHeader; onOpen?: () => void }) {
  const tone = TONE[header.tone];
  const body = (
    <>
      {onOpen && (
        <span className="mb-1 flex items-center gap-1.5">
          <span className="flex-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-400">{REPORT_NAME[header.id]}</span>
          <ChevronRight size={15} className="shrink-0 text-neutral-500" aria-hidden="true" />
        </span>
      )}
      <span className="flex items-start gap-2">
        <tone.Icon size={18} strokeWidth={2.25} className={`mt-px shrink-0 ${tone.ink}`} aria-hidden="true" />
        <span className="text-sm font-semibold leading-snug text-white" data-testid="scan-header-verdict">
          {header.verdict}
        </span>
      </span>
      {(header.figures.length > 0 || header.drawing) && (
        <span className="mt-2.5 flex items-end gap-3">
          {header.figures.map((f) => (
            <span key={f.label} className="min-w-0 flex-1">
              <b className={`num block text-[22px] font-bold leading-tight ${f.tone ? FIGURE_INK[f.tone] : 'text-white'}`}>{f.value}</b>
              <span className="block text-[11px] leading-tight text-neutral-400">{f.label}</span>
            </span>
          ))}
          {header.drawing && <Drawing drawing={header.drawing} />}
        </span>
      )}
    </>
  );
  const cls = `block w-full rounded-2xl border-l-4 p-3 text-left ${tone.box}`;
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${cls} active:scale-[0.99]`} data-testid={`scan-global-${header.id}`} data-tone={header.tone} aria-label={`${REPORT_NAME[header.id]}: ${header.verdict}`}>
      {body}
    </button>
  ) : (
    <section className={cls} aria-label={`Resumen de ${REPORT_NAME[header.id]}`} data-testid="scan-header" data-tone={header.tone}>
      {body}
    </section>
  );
}

/** La pantalla global del Escáner: lo primero que ve la app en ti y las cinco cabeceras, de lo más urgente a lo menos. Al tocar una, su informe. */
export function ScanGlobal({ headers, headline, onOpen }: { headers: ScanHeader[]; headline: string | null; onOpen: (chip: ScanChipId) => void }) {
  return (
    <div className="flex flex-col gap-2.5" data-testid="scan-global">
      <div className="rounded-2xl bg-white/[0.06] p-3.5">
        <p className="text-[11px] text-neutral-400">Lo primero que veo en ti</p>
        <p className="mt-0.5 text-[15px] font-semibold leading-snug text-white" data-testid="scan-global-headline">
          {headline ?? 'Apunta unos WOD y series: el Escáner empezará a verte.'}
        </p>
      </div>
      {headers.map((h) => (
        <ScanHeaderCard key={h.id} header={h} onOpen={() => onOpen(h.id)} />
      ))}
      <p className="px-1 text-[11px] leading-snug text-neutral-500">Últimos 3 meses (la recuperación, 4 semanas). El periodo se elige dentro de cada informe. Un informe sin datos suficientes sale en gris.</p>
    </div>
  );
}
