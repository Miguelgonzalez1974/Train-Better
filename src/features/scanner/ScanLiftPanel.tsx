import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { allLiftFacts } from '../../engine/liftFacts';
import { buildLiftScan, LIFT_MIN_DAYS, liftScanDetail, type BalanceRow, type LiftDetail, type LiftRow, type LiftScan, type LiftVerdict, type SetQualityCount } from '../../engine/liftScan';
import { addDaysIso } from '../../engine/periodization';
import { SCAN_PERIODS, type ScanPeriod } from '../../engine/wodScan';
import { Choice, Counter, shortDate, Square } from './shared';

const VERDICT: Record<LiftVerdict, { text: string; fill: string; ink: string; pill: string }> = {
  sube: { text: 'Sube', fill: 'bg-good', ink: 'text-good', pill: 'bg-good/15 text-good' },
  parado: { text: 'Parado', fill: 'bg-warn', ink: 'text-warn', pill: 'bg-warn/15 text-warn' },
  baja: { text: 'Baja', fill: 'bg-bad', ink: 'text-bad', pill: 'bg-bad/15 text-bad' },
  faltan: { text: 'Faltan', fill: 'bg-neutral-600', ink: 'text-neutral-400', pill: 'border border-dashed border-white/25 text-neutral-400' },
};

const BEFORE: Record<ScanPeriod, string> = { '4s': 'las 4 semanas anteriores', '3m': 'los 3 meses anteriores', '1a': 'el año anterior' };

const kg = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });
const signed = (n: number) => (n > 0 ? `+${kg(n)}` : n < 0 ? `−${kg(-n)}` : '=');

function Pill({ verdict, missing }: { verdict: LiftVerdict; missing: number }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-center text-[11px] font-bold ${VERDICT[verdict].pill}`} data-testid="lift-verdict" data-verdict={verdict}>
      {verdict === 'faltan' ? `Faltan ${missing}` : VERDICT[verdict].text}
    </span>
  );
}

/** Cómo salen las series: limpias, justas y falladas. Las dadas por buenas «como estaba previsto» no entran. */
function QualityBar({ q }: { q: SetQualityCount }) {
  const parts = [
    { id: 'clean', label: 'Limpias', n: q.clean, fill: 'bg-white' },
    { id: 'justas', label: 'Justas', n: q.justas, fill: 'bg-warn' },
    { id: 'falladas', label: 'Falladas', n: q.falladas, fill: 'bg-bad' },
  ].filter((p) => p.n > 0);
  return (
    <>
      <div className="mt-2.5 flex h-[22px] gap-0.5 overflow-hidden rounded-[7px]" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.id} className={`min-w-[3px] ${p.fill}`} style={{ flexGrow: p.n, flexBasis: 0 }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {parts.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-neutral-300">
            <Square className={p.fill} />
            {p.label}
            <b className="num font-bold text-white">{Math.round((100 * p.n) / q.annotated)} %</b>
          </span>
        ))}
      </div>
    </>
  );
}

const plannedNote = (n: number) => `${n === 1 ? '1 serie dada' : `${n} series dadas`} por buenas «como estaba previsto» no ${n === 1 ? 'cuenta' : 'cuentan'} aquí.`;

function SeriesCard({ quality, period }: { quality: LiftScan['quality']; period: ScanPeriod }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Cómo salen tus series" data-testid="scan-lift-quality">
      {quality.pct === null ? (
        <p className="text-[13px] leading-snug text-neutral-300">Ninguna serie anotada como salió: al anotar, marca el peso y si fue justa o fallada.</p>
      ) : (
        <>
          <p className="flex items-baseline justify-between gap-2">
            <span className="flex items-baseline gap-2">
              <span className="num text-[34px] font-extrabold leading-none text-white">{quality.pct} %</span>
              <span className="text-[13px] font-semibold text-white">series limpias</span>
            </span>
            <span className="shrink-0 text-[11px] text-neutral-500">
              {quality.clean} de {quality.annotated}
            </span>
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
          <QualityBar q={quality} />
        </>
      )}
      {quality.planned > 0 && <p className="mt-2 text-[11px] leading-snug text-neutral-400">{plannedNote(quality.planned)}</p>}
    </section>
  );
}

function Groups({ groups, onOpen }: { groups: LiftScan['groups']; onOpen: (key: string) => void }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Qué entrenas y cómo va" data-testid="scan-lift-groups">
      <p className="text-[13px] font-bold text-white">Qué entrenas y cómo va</p>
      <div className="mt-2 flex h-[22px] gap-0.5 overflow-hidden rounded-[7px]" aria-hidden="true">
        {groups.map((g) => (
          <span key={g.id} className={`min-w-[3px] ${VERDICT[g.verdict].fill}`} style={{ flexGrow: g.sets, flexBasis: 0 }} />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3">
        {groups.map((g) => (
          <button key={g.id} type="button" disabled={g.lift === null} onClick={() => g.lift && onOpen(g.lift)} className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap text-[11px] text-neutral-300" data-testid={`scan-lift-group-${g.id}`} data-verdict={g.verdict}>
            <Square className={VERDICT[g.verdict].fill} />
            {g.label}
            <b className="num font-bold text-white">{g.share} %</b>
            <span className="sr-only">: {g.verdict === 'faltan' ? 'faltan datos' : VERDICT[g.verdict].text}</span>
          </button>
        ))}
      </div>
      <p className="flex flex-wrap gap-x-3 text-[11px] text-neutral-500">
        {(['sube', 'parado', 'baja', 'faltan'] as const).map((v) => (
          <span key={v} className={VERDICT[v].ink}>
            {v === 'faltan' ? 'Gris: faltan datos' : VERDICT[v].text}
          </span>
        ))}
      </p>
    </section>
  );
}

function Spark({ values, className }: { values: number[]; className: string }) {
  const shown = values.slice(-12);
  const min = Math.min(...shown);
  const span = Math.max(...shown) - min;
  const x = (i: number) => (shown.length === 1 ? 72 : 2 + (70 * i) / (shown.length - 1));
  const y = (v: number) => (span === 0 ? 14 : 24 - (20 * (v - min)) / span);
  return (
    <svg width="74" height="28" viewBox="0 0 74 28" className={`shrink-0 ${className}`} aria-hidden="true">
      {shown.length > 1 && <polyline points={shown.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" />}
      {shown.length > 0 && <circle cx={x(shown.length - 1)} cy={y(shown[shown.length - 1])} r="2.5" fill="currentColor" />}
    </svg>
  );
}

function Row({ row, onOpen }: { row: LiftRow; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[minmax(0,1fr)_74px_66px] items-center gap-2 py-2.5 text-left" data-testid={`scan-lift-row-${row.key}`}>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-white">{row.label}</span>
          <span className="num block text-[11px] text-neutral-400">
            {row.current === null ? 'sin 1RM aún' : `${kg(row.current)} kg`}
            {row.delta !== null && <b className={`ml-1 ${VERDICT[row.verdict].ink}`}>{signed(row.delta)}</b>}
          </span>
        </span>
        <Spark values={row.spark} className={VERDICT[row.verdict].ink} />
        <Pill verdict={row.verdict} missing={row.missing} />
      </button>
    </li>
  );
}

function Balance({ rows }: { rows: BalanceRow[] }) {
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

/** La curva del 1RM estimado en el periodo, con tu récord de línea de puntos. */
function Chart({ detail }: { detail: LiftDetail }) {
  const { points, record } = detail;
  if (points.length === 0) return null;
  const values = [...points.map((p) => p.kg), ...(record ? [record] : [])];
  const min = Math.min(...values) * 0.97;
  const max = Math.max(...values) * 1.01;
  const time = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
  const first = time(points[0].date);
  const width = time(points[points.length - 1].date) - first;
  const x = (iso: string) => (width === 0 ? 140 : 6 + (268 * (time(iso) - first)) / width);
  const y = (v: number) => 76 - (68 * (v - min)) / (max - min);
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="1RM estimado" data-testid="scan-lift-chart">
      <p className="text-[11px] text-neutral-400">1RM estimado{record ? ` · la línea de puntos es tu récord (${kg(record)} kg)` : ''}</p>
      <svg width="100%" viewBox="0 0 280 82" className={`mt-2 ${VERDICT[detail.verdict].ink}`} role="img" aria-label={`De ${kg(points[0].kg)} a ${kg(points[points.length - 1].kg)} kg`}>
        {record && <line x1="0" y1={y(record)} x2="280" y2={y(record)} className="text-neutral-400" stroke="currentColor" strokeDasharray="4 4" />}
        {points.length > 1 && <polyline points={points.map((p) => `${x(p.date)},${y(p.kg)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" />}
        {points.map((p) => (
          <circle key={p.date} cx={x(p.date)} cy={y(p.kg)} r={p.test ? 5 : 3} fill="currentColor" />
        ))}
      </svg>
      <p className="mt-1 flex justify-between text-[10px] text-neutral-500">
        <span>{shortDate(points[0].date)}</span>
        {points.length > 1 && <span>{shortDate(points[points.length - 1].date)}</span>}
      </p>
    </section>
  );
}

function Figure({ value, label, tone }: { value: string; label: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/[0.04] px-3 py-3">
      <p className={`num text-xl font-bold leading-tight ${tone ?? 'text-white'}`}>{value}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-neutral-400">{label}</p>
    </div>
  );
}

function Detail({ detail, periodLabel, onBack }: { detail: LiftDetail; periodLabel: string; onBack: () => void }) {
  const { rpe, top, quality } = detail;
  const harder = rpe !== null && rpe.before !== null && rpe.recent >= rpe.before + 0.4;
  return (
    <div className="flex flex-col gap-3" data-testid="scan-lift-detail">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Volver a la lista" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white" data-testid="scan-lift-back">
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold leading-tight text-white">{detail.label}</p>
          <p className="text-[11px] text-neutral-400">
            {detail.days} {detail.days === 1 ? 'día' : 'días'} en {periodLabel}
          </p>
        </div>
        <Pill verdict={detail.verdict} missing={detail.missing} />
      </div>
      {detail.verdict === 'faltan' && (
        <p className="rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-snug text-neutral-300">
          Para decir si sube o se para necesito {detail.missing === 1 ? '1 día más' : `${detail.missing} días más`} con series anotadas como salieron.
        </p>
      )}
      <Chart detail={detail} />
      <div className="grid grid-cols-2 gap-2">
        <Figure value={detail.current === null ? '—' : `${kg(detail.current)} kg`} label="1RM estimado" />
        {detail.weeksFlat !== null ? (
          <Figure value={`${detail.weeksFlat} sem`} label="sin subir" tone={VERDICT[detail.verdict].ink} />
        ) : (
          <Figure value={detail.delta === null ? '—' : `${signed(detail.delta)} kg`} label="frente al tramo anterior" tone={detail.delta !== null && detail.delta > 0 ? 'text-good' : undefined} />
        )}
        <Figure value={top ? `${kg(top.kg)} kg` : '—'} label={top ? `lo más pesado completado${top.reps ? ` (×${top.reps})` : ''}` : 'sin series completadas'} />
        <Figure value={rpe ? kg(rpe.recent) : '—'} label={rpe ? `RPE de la serie pesada${rpe.before !== null ? ` (antes ${kg(rpe.before)})` : ''}` : 'sin RPE anotado'} tone={harder ? 'text-bad' : undefined} />
      </div>
      {quality.annotated > 0 && (
        <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Cómo salen tus series">
          <p className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-semibold text-white">Cómo salen tus series</span>
            <span className="text-[11px] text-neutral-500">{quality.annotated} anotadas</span>
          </p>
          <QualityBar q={quality} />
        </section>
      )}
      {detail.advice && (
        <div className="rounded-2xl bg-info/10 p-3.5" data-testid="scan-lift-advice">
          <p className="text-[11px] font-semibold text-info">Qué haría</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-white">{detail.advice}</p>
          <p className="mt-1 text-[11px] text-neutral-400">Es solo un consejo: tu programación no cambia.</p>
        </div>
      )}
      <section aria-label="Tus últimos">
        <p className="text-[11px] text-neutral-500">Tus últimos</p>
        <ul className="divide-y divide-white/[0.06]">
          {detail.recent.map((d) => (
            <li key={d.date} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="num block text-[13px] font-semibold leading-snug text-white">
                  {shortDate(d.date)} · {d.text}
                </span>
                {d.rpe !== null && <span className="block text-[11px] text-neutral-500">RPE {kg(d.rpe)}</span>}
              </span>
              <span className={`shrink-0 text-[11px] ${d.tone === 'bad' ? 'text-bad' : d.tone === 'warn' ? 'text-warn' : 'text-neutral-400'}`}>{d.tag}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** El chip «Fuerza» del Escáner: qué barra está parada, cómo salen las series, qué sube o baja y en qué proporción cojeas. */
export function ScanLiftPanel({ profile, history, todayIso, extra }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string; extra?: ReactNode }) {
  const [period, setPeriod] = useState<ScanPeriod>('3m');
  const [open, setOpen] = useState<string | null>(null);
  const facts = useMemo(() => allLiftFacts(profile, history), [profile, history]);
  const scan = useMemo(() => buildLiftScan(facts, profile, history, todayIso, period), [facts, profile, history, todayIso, period]);
  const detail = useMemo(() => (open ? liftScanDetail(facts, profile, todayIso, period, open) : null), [facts, profile, todayIso, period, open]);
  const days = SCAN_PERIODS.find((p) => p.id === period)!.days;
  const periodLabel = SCAN_PERIODS.find((p) => p.id === period)!.label;
  // El periodo pide más atrás de lo que hay guardado: se dice desde cuándo hay datos.
  const shortData = scan.since !== null && scan.since > addDaysIso(todayIso, -days + 7);
  const judged = scan.lifts.filter((l) => l.verdict !== 'faltan').length;

  if (detail) return <Detail detail={detail} periodLabel={periodLabel} onBack={() => setOpen(null)} />;

  return (
    <div className="flex flex-col gap-3" data-testid="scan-lift">
      <Choice items={SCAN_PERIODS} active={period} onChange={setPeriod} label="Periodo" />
      {scan.sets === 0 && scan.tests === 0 ? (
        <p className="rounded-2xl bg-white/[0.04] p-4 text-[13px] leading-relaxed text-neutral-400" data-testid="scan-lift-empty">
          Todavía no hay series de fuerza u halterofilia en este periodo. Cuando anotes tus series, aparecerán aquí.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2 py-1" data-testid="scan-lift-counters">
            <Counter value={scan.sessions} label="Sesiones" />
            <Counter value={scan.sets} label="Series" />
            <Counter value={scan.records} label="Récords" />
            <Counter value={scan.tests} label="Tests" />
          </div>
          {shortData && <p className="-mt-1 text-center text-[11px] text-neutral-500">Con datos desde el {shortDate(scan.since!)}.</p>}
          {scan.stalled ? (
            <button type="button" onClick={() => setOpen(scan.stalled!.key)} className="flex w-full items-center gap-3 rounded-2xl bg-bad/10 p-3.5 text-left" data-testid="scan-lift-stalled">
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-bad">Lo que está parado</span>
                <span className="block text-sm font-semibold leading-snug text-white">{scan.stalled.title}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-bad" aria-hidden="true" />
            </button>
          ) : (
            <p className="rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-snug text-neutral-300" data-testid="scan-lift-reading">
              {judged === 0 ? `Todavía te estoy leyendo: para decir si una barra sube o se para necesito ${LIFT_MIN_DAYS} días con series anotadas como salieron.` : 'Ninguna barra parada en este periodo.'}
            </p>
          )}
          <SeriesCard quality={scan.quality} period={period} />
          {scan.groups.length > 0 && <Groups groups={scan.groups} onOpen={setOpen} />}
          {scan.lifts.length > 0 && (
            <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Tus barras">
              <p className="text-[13px] font-bold text-white">
                Tus barras <span className="text-[11px] font-normal text-neutral-500">· 1RM estimado</span>
              </p>
              <ul className="divide-y divide-white/[0.06]">
                {scan.lifts.map((row) => (
                  <Row key={row.key} row={row} onOpen={() => setOpen(row.key)} />
                ))}
              </ul>
              <p className="text-[11px] leading-snug text-neutral-500">Sale de tus series: una semana ligera lo baja sin que hayas perdido fuerza.</p>
            </section>
          )}
        </>
      )}
      {scan.balance.length > 0 && <Balance rows={scan.balance} />}
      {extra}
    </div>
  );
}
