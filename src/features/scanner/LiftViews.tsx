import type { BalanceRow, LiftRow, LiftScan, LiftVerdict, SetQualityCount } from '../../engine/liftScan';
import type { ScanPeriod } from '../../engine/wodScan';
import { Square } from './shared';

export const VERDICT: Record<LiftVerdict, { text: string; fill: string; ink: string; pill: string; border: string }> = {
  sube: { text: 'Sube', fill: 'bg-good', ink: 'text-good', pill: 'bg-good/15 text-good', border: 'border-good' },
  parado: { text: 'Parado', fill: 'bg-warn', ink: 'text-warn', pill: 'bg-warn/15 text-warn', border: 'border-warn' },
  baja: { text: 'Baja', fill: 'bg-bad', ink: 'text-bad', pill: 'bg-bad/15 text-bad', border: 'border-bad' },
  faltan: { text: 'Faltan', fill: 'bg-neutral-600', ink: 'text-neutral-400', pill: 'border border-dashed border-white/25 text-neutral-400', border: 'border-neutral-600' },
};

const BEFORE: Record<ScanPeriod, string> = { '4s': 'las 4 semanas anteriores', '3m': 'los 3 meses anteriores', '1a': 'el año anterior' };

export const kg = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });
export const signed = (n: number) => (n > 0 ? `+${kg(n)}` : n < 0 ? `−${kg(-n)}` : '=');

export function Pill({ verdict, missing }: { verdict: LiftVerdict; missing: number }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-center text-[11px] font-bold ${VERDICT[verdict].pill}`} data-testid="lift-verdict" data-verdict={verdict}>
      {verdict === 'faltan' ? `Faltan ${missing}` : VERDICT[verdict].text}
    </span>
  );
}

const QUALITY_PARTS = (q: SetQualityCount) =>
  [
    { id: 'clean', label: 'Limpias', n: q.clean, fill: 'bg-white', stroke: 'stroke-white' },
    { id: 'justas', label: 'Justas', n: q.justas, fill: 'bg-warn', stroke: 'stroke-warn' },
    { id: 'falladas', label: 'Falladas', n: q.falladas, fill: 'bg-bad', stroke: 'stroke-bad' },
  ].filter((p) => p.n > 0);

/** Cómo salen las series: limpias, justas y falladas. Las dadas por buenas «como estaba previsto» no entran. */
export function QualityBar({ q }: { q: SetQualityCount }) {
  const parts = QUALITY_PARTS(q);
  return (
    <>
      <div className="mt-2.5 flex h-[22px] gap-0.5 overflow-hidden rounded-[7px]" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.id} className={`min-w-[3px] ${p.fill}`} style={{ flexGrow: p.n, flexBasis: 0 }} />
        ))}
      </div>
      <Legend q={q} />
    </>
  );
}

function Legend({ q }: { q: SetQualityCount }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
      {QUALITY_PARTS(q).map((p) => (
        <span key={p.id} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-neutral-300">
          <Square className={p.fill} />
          {p.label}
          <b className="num font-bold text-white">{Math.round((100 * p.n) / q.annotated)} %</b>
        </span>
      ))}
    </div>
  );
}

const plannedNote = (n: number) => `${n === 1 ? '1 serie dada' : `${n} series dadas`} por buenas «como estaba previsto» no ${n === 1 ? 'cuenta' : 'cuentan'} aquí.`;

const RADIUS = 31;
const CIRC = 2 * Math.PI * RADIUS;

/** Series limpias: un anillo con lo limpio, lo justo y lo fallado, y cómo va frente al periodo anterior. */
export function SeriesRing({ quality, period }: { quality: LiftScan['quality']; period: ScanPeriod }) {
  const parts = QUALITY_PARTS(quality);
  let offset = 0;
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Cómo salen tus series" data-testid="scan-lift-quality">
      {quality.pct === null ? (
        <p className="text-[13px] leading-snug text-neutral-300">Ninguna serie anotada como salió: al anotar, marca el peso y si fue justa o fallada.</p>
      ) : (
        <>
          <div className="flex items-center gap-3.5">
            <svg width="76" height="76" viewBox="0 0 76 76" className="shrink-0" role="img" aria-label={`${quality.pct} % de series limpias`}>
              <circle cx="38" cy="38" r={RADIUS} fill="none" strokeWidth="9" className="stroke-white/10" />
              {parts.map((p) => {
                const len = (CIRC * p.n) / quality.annotated;
                const circle = <circle key={p.id} cx="38" cy="38" r={RADIUS} fill="none" strokeWidth="9" strokeDasharray={`${len} ${CIRC - len}`} strokeDashoffset={-offset} transform="rotate(-90 38 38)" className={p.stroke} />;
                offset += len;
                return circle;
              })}
              <text x="38" y="43" textAnchor="middle" fontSize="17" fontWeight="700" className="num fill-white">
                {quality.pct}%
              </text>
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">series limpias</p>
              <p className="text-[11px] text-neutral-400">
                {quality.clean} de {quality.annotated} anotadas
              </p>
              {quality.delta !== null && (
                <p className="mt-1 text-[11px] text-neutral-400">
                  {quality.delta === 0 ? (
                    `Igual que en ${BEFORE[period]}.`
                  ) : (
                    <>
                      <b className={quality.delta > 0 ? 'text-good' : 'text-warn'}>
                        {quality.delta > 0 ? '▲' : '▼'} {Math.abs(quality.delta)} {Math.abs(quality.delta) === 1 ? 'punto' : 'puntos'}
                      </b>{' '}
                      frente a {BEFORE[period]}
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
          <Legend q={quality} />
        </>
      )}
      {quality.planned > 0 && <p className="mt-2 text-[11px] leading-snug text-neutral-400">{plannedNote(quality.planned)}</p>}
    </section>
  );
}

/** Qué entrenas y cómo va: una ficha por grupo, con su parte de las series y el veredicto de su barra. */
export function GroupTiles({ groups, onOpen }: { groups: LiftScan['groups']; onOpen: (key: string) => void }) {
  return (
    <section aria-label="Qué entrenas y cómo va" data-testid="scan-lift-groups">
      <p className="mb-1.5 text-[13px] font-bold text-white">Qué entrenas y cómo va</p>
      <div className="grid grid-cols-3 gap-1.5">
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            disabled={g.lift === null}
            onClick={() => g.lift && onOpen(g.lift)}
            className={`min-w-0 rounded-xl border-t-[3px] bg-white/[0.05] p-2.5 text-left ${VERDICT[g.verdict].border}`}
            data-testid={`scan-lift-group-${g.id}`}
            data-verdict={g.verdict}
          >
            <span className="block truncate text-xs text-white">{g.label}</span>
            <b className="num block text-[17px] font-bold leading-tight text-white">{g.share} %</b>
            <span className={`block text-[11px] ${VERDICT[g.verdict].ink}`}>{g.verdict === 'faltan' ? 'Faltan datos' : VERDICT[g.verdict].text}</span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-neutral-400">
        {(['sube', 'parado', 'baja', 'faltan'] as const).map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5">
            <Square className={VERDICT[v].fill} />
            {v === 'faltan' ? 'Faltan datos' : VERDICT[v].text}
          </span>
        ))}
      </p>
    </section>
  );
}

function Spark({ values, className }: { values: number[]; className: string }) {
  const shown = values.slice(-12);
  if (shown.length === 0) return null;
  const min = Math.min(...shown);
  const span = Math.max(...shown) - min;
  const x = (i: number) => (shown.length === 1 ? 146 : 2 + (144 * i) / (shown.length - 1));
  const y = (v: number) => (span === 0 ? 15 : 27 - (24 * (v - min)) / span);
  return (
    <svg width="100%" viewBox="0 0 150 30" className={className} aria-hidden="true">
      {shown.length > 1 && <polyline points={shown.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />}
      <circle cx={x(shown.length - 1)} cy={y(shown[shown.length - 1])} r="2.5" fill="currentColor" />
    </svg>
  );
}

/** Tus barras: una ficha por levantamiento con su 1RM estimado, el cambio, la curva y el veredicto. */
export function LiftTiles({ lifts, onOpen }: { lifts: LiftRow[]; onOpen: (key: string) => void }) {
  return (
    <section aria-label="Tus barras" data-testid="scan-lift-tiles">
      <div className="grid grid-cols-2 gap-2">
        {lifts.map((row) => (
          <button key={row.key} type="button" onClick={() => onOpen(row.key)} className={`flex min-w-0 flex-col gap-1 rounded-xl border-t-[3px] bg-white/[0.05] p-2.5 text-left active:scale-[0.98] ${VERDICT[row.verdict].border}`} data-testid={`scan-lift-row-${row.key}`}>
            <span className="text-[13px] font-semibold leading-tight text-white">{row.label}</span>
            <span className="num text-xl font-bold leading-tight text-white">
              {row.current === null ? <span className="text-xs font-normal text-neutral-400">sin 1RM aún</span> : `${kg(row.current)} kg`}
              {row.delta !== null && <b className={`ml-1.5 text-xs ${VERDICT[row.verdict].ink}`}>{signed(row.delta)}</b>}
            </span>
            <Spark values={row.spark} className={VERDICT[row.verdict].ink} />
            <span className="self-start">
              <Pill verdict={row.verdict} missing={row.missing} />
            </span>
            {row.weeksFlat !== null && (
              <span className="text-[11px] text-neutral-400">
                {row.weeksFlat} {row.weeksFlat === 1 ? 'semana' : 'semanas'} sin subir
              </span>
            )}
            {row.verdict === 'faltan' && <span className="text-[11px] text-neutral-400">{row.missing === 1 ? '1 día más' : `${row.missing} días más`} con series anotadas</span>}
          </button>
        ))}
      </div>
      <p className="mt-2 px-1 text-[11px] leading-snug text-neutral-500">1RM estimado. Sale de tus series: una semana ligera lo baja sin que hayas perdido fuerza.</p>
    </section>
  );
}

/** Dónde cojeas: cada proporción entre tus marcas frente a lo esperable (la raya). */
export function Balance({ rows }: { rows: BalanceRow[] }) {
  const ink = { good: 'text-good', mid: 'text-warn', low: 'text-bad', none: 'text-neutral-400' } as const;
  const fill = { good: 'bg-good', mid: 'bg-warn', low: 'bg-bad', none: 'bg-neutral-600' } as const;
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Dónde cojeas" data-testid="scan-lift-balance">
      <p className="text-[13px] font-bold text-white">Dónde cojeas</p>
      <p className="text-[11px] text-neutral-500">Con tus marcas de ahora. La raya es lo esperable.</p>
      <ul className="divide-y divide-white/[0.06]">
        {rows.map((r) => (
          <li key={r.id} className="py-2" data-testid={`scan-lift-balance-${r.id}`}>
            <p className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-[13px] font-semibold text-white">{r.label}</span>
              <span className={`num shrink-0 text-[13px] ${ink[r.tone]}`}>{r.value}</span>
            </p>
            <div className="relative mt-1.5 h-[7px] rounded-full bg-white/10" aria-hidden="true">
              <span className={`block h-full rounded-full ${fill[r.tone]}`} style={{ width: `${Math.min(100, r.ratio * 80)}%` }} />
              <span className="absolute -top-[3px] left-[80%] h-[13px] w-0.5 bg-white" />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-neutral-400">
              {r.missingKg > 0 ? `Te faltan unos ${r.missingKg} kg de ${r.lift} para ir a la par.` : r.ratio > 1.07 ? 'Por encima de lo esperable.' : 'En su sitio.'}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
