import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { allLiftFacts } from '../../engine/liftFacts';
import { buildLiftScan, LIFT_MIN_DAYS, liftScanDetail, type LiftDetail } from '../../engine/liftScan';
import { addDaysIso } from '../../engine/periodization';
import { SCAN_PERIODS, type ScanPeriod } from '../../engine/wodScan';
import { ChipTabs } from '../shell/ChipTabs';
import { Balance, GroupTiles, kg, LiftTiles, Pill, QualityBar, SeriesRing, signed, VERDICT } from './LiftViews';
import { liftHeader } from '../../engine/scanHeaders';
import { ScanHeaderCard } from './ScanHeader';
import { Choice, Counter, shortDate } from './shared';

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

type LiftTab = 'resumen' | 'barras' | 'equilibrio' | 'respuesta';

const TABS: { id: LiftTab; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'barras', label: 'Barras' },
  { id: 'equilibrio', label: 'Equilibrio' },
  { id: 'respuesta', label: 'Respuesta' },
];

const emptyNote = (text: string, testId: string) => (
  <p className="rounded-2xl bg-white/[0.04] p-4 text-[13px] leading-relaxed text-neutral-400" data-testid={testId}>
    {text}
  </p>
);

/**
 * El chip «Fuerza» del Escáner, en cuatro vistas con un solo periodo: «Resumen» (qué está parado, cómo salen las series y qué entrenas), «Barras» (el 1RM de cada
 * levantamiento), «Equilibrio» (dónde cojeas y los grupos desviados) y «Respuesta» (cómo respondes a las cargas, si el coach acierta y el volumen).
 */
export function ScanLiftPanel({ profile, history, todayIso, extra }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string; extra: { balance: ReactNode; response: ReactNode } }) {
  const [period, setPeriod] = useState<ScanPeriod>('3m');
  const [tab, setTab] = useState<LiftTab>('resumen');
  const [open, setOpen] = useState<string | null>(null);
  const facts = useMemo(() => allLiftFacts(profile, history), [profile, history]);
  const scan = useMemo(() => buildLiftScan(facts, profile, history, todayIso, period), [facts, profile, history, todayIso, period]);
  const header = useMemo(() => {
    try {
      return liftHeader(scan);
    } catch {
      return null;
    }
  }, [scan]);
  const detail = useMemo(() => (open ? liftScanDetail(facts, profile, todayIso, period, open) : null), [facts, profile, todayIso, period, open]);
  const days = SCAN_PERIODS.find((p) => p.id === period)!.days;
  const periodLabel = SCAN_PERIODS.find((p) => p.id === period)!.label;
  // El periodo pide más atrás de lo que hay guardado: se dice desde cuándo hay datos.
  const shortData = scan.since !== null && scan.since > addDaysIso(todayIso, -days + 7);
  const judged = scan.lifts.filter((l) => l.verdict !== 'faltan').length;
  const empty = scan.sets === 0 && scan.tests === 0;

  if (detail) return <Detail detail={detail} periodLabel={periodLabel} onBack={() => setOpen(null)} />;

  return (
    <div className="flex flex-col gap-3" data-testid="scan-lift">
      <Choice items={SCAN_PERIODS} active={period} onChange={setPeriod} label="Periodo" />
      {header && <ScanHeaderCard header={header} />}
      <ChipTabs items={TABS} active={tab} onChange={setTab} label="Vistas del informe de fuerza" />
      {tab === 'resumen' &&
        (empty ? (
          emptyNote('Todavía no hay series de fuerza u halterofilia en este periodo. Cuando anotes tus series, aparecerán aquí.', 'scan-lift-empty')
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 py-1" data-testid="scan-lift-counters">
              <Counter value={scan.sets} label="Series" />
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
            <SeriesRing quality={scan.quality} period={period} />
            {scan.groups.length > 0 && <GroupTiles groups={scan.groups} onOpen={setOpen} />}
          </>
        ))}
      {tab === 'barras' && (scan.lifts.length > 0 ? <LiftTiles lifts={scan.lifts} onOpen={setOpen} /> : emptyNote('Todavía no hay barras con series en este periodo.', 'scan-lift-no-bars'))}
      {tab === 'equilibrio' && (
        <>
          {scan.balance.length > 0 ? <Balance rows={scan.balance} /> : emptyNote('Todavía no hay marcas suficientes para comparar proporciones.', 'scan-lift-no-balance')}
          {extra.balance}
        </>
      )}
      {tab === 'respuesta' && extra.response}
    </div>
  );
}
