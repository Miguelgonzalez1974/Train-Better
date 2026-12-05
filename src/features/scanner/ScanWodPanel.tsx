import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { addDaysIso } from '../../engine/periodization';
import { allWodFacts } from '../../engine/wodFacts';
import { buildWodScan, SCAN_DIMENSIONS, SCAN_PERIODS, wodScanDetail, type ScanDetail, type ScanDimension, type ScanPeriod, type ScanRow, type ScanVerdict } from '../../engine/wodScan';

const SHORT_DATE = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const shortDate = (iso: string) => SHORT_DATE.format(new Date(`${iso}T12:00:00`)).replace('.', '');

const VERDICT: Record<ScanVerdict, { text: string; className: string }> = {
  bien: { text: 'Rindes bien', className: 'bg-good/15 text-good' },
  objetivo: { text: 'En objetivo', className: 'bg-warn/15 text-warn' },
  bajas: { text: 'Bajas', className: 'bg-bad/15 text-bad' },
  faltan: { text: 'Faltan', className: 'border border-dashed border-white/25 text-neutral-400' },
};

function Pill({ verdict, missing }: { verdict: ScanVerdict; missing: number }) {
  const v = VERDICT[verdict];
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${v.className}`} data-testid="scan-verdict" data-verdict={verdict}>
      {verdict === 'faltan' ? `Faltan ${missing}` : v.text}
    </span>
  );
}

function Choice<T extends string>({ items, active, onChange, label }: { items: { id: T; label: string }[]; active: T; onChange: (id: T) => void; label: string }) {
  return (
    <div className="flex gap-0.5 rounded-full bg-white/[0.06] p-0.5" role="radiogroup" aria-label={label}>
      {items.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={active === c.id}
          onClick={() => onChange(c.id)}
          className={`min-h-8 flex-auto whitespace-nowrap rounded-full px-1.5 text-[11px] font-semibold transition-colors ${active === c.id ? 'bg-white/15 text-white' : 'text-neutral-400 hover:text-neutral-100'}`}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

function Counter({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-0 text-center">
      <p className="num text-xl font-bold leading-tight text-white">{value}</p>
      <p className="mt-0.5 text-[11px] text-neutral-500">{label}</p>
    </div>
  );
}

function Row({ row, onOpen }: { row: ScanRow; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="w-full rounded-2xl bg-white/[0.04] px-3.5 py-3 text-left" data-testid={`scan-row-${row.id}`}>
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-sm font-semibold text-white">
          {row.label}
          {row.note && <span className="ml-1.5 text-[11px] font-normal text-neutral-500">{row.note}</span>}
        </span>
        <Pill verdict={row.verdict} missing={row.missing} />
        <ChevronRight size={14} className="shrink-0 text-neutral-600" aria-hidden="true" />
      </span>
      <span className="num mt-1 block text-[11px] text-neutral-400">
        {row.count} WOD · {row.share} %{row.verdict === 'faltan' && row.count >= 3 ? ` · solo ${row.judged} con datos para juzgar` : ''}
      </span>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
        <span className="block h-full rounded-full bg-info" style={{ width: `${row.share}%` }} />
      </span>
    </button>
  );
}

function Figure({ value, label, tone }: { value: string; label: string; tone?: 'bad' | 'good' }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/[0.04] px-3 py-3">
      <p className={`num text-xl font-bold leading-tight ${tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : 'text-white'}`}>{value}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-neutral-400">{label}</p>
    </div>
  );
}

function Figures({ signals }: { signals: ScanDetail['signals'] }) {
  const { vsTarget, scaled, capped, hard } = signals;
  const pct = vsTarget ? Math.round((vsTarget.ratio - 1) * 100) : null;
  return (
    <div className="grid grid-cols-2 gap-2">
      {pct === null ? (
        <Figure value="—" label="sin resultados con objetivo previsto" />
      ) : (
        <Figure value={`${Math.abs(pct)} %`} label={`${pct < 0 ? 'peor' : pct > 0 ? 'mejor' : 'igual'} que lo previsto (${vsTarget!.of} WOD)`} tone={pct <= -4 ? 'bad' : pct >= 4 ? 'good' : undefined} />
      )}
      <Figure value={`${scaled.n} de ${scaled.of}`} label="escalados" />
      <Figure value={capped.of === 0 ? '—' : `${capped.n} de ${capped.of}`} label={capped.of === 0 ? 'ninguno por tiempo anotado' : 'sin terminar'} />
      <Figure value={hard.of === 0 ? '—' : `${hard.n} de ${hard.of}`} label={hard.of === 0 ? 'sin decir cómo se hicieron' : 'se te hicieron duros'} />
    </div>
  );
}

/** Dónde se te va el ritmo: la velocidad media en cada cuarto del WOD. */
function Quarters({ quarters }: { quarters: ScanDetail['quarters'] }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3.5" aria-label="Dónde te hundes">
      <p className="text-sm font-semibold text-white">Dónde te hundes</p>
      {quarters === null ? (
        <p className="mt-1 text-[11px] leading-snug text-neutral-400">Marca las rondas con el reloj en WODs de 4 o más y aquí verás en qué parte pierdes ritmo.</p>
      ) : (
        <>
          <p className="mt-0.5 text-[11px] text-neutral-400">
            Tu velocidad en cada cuarto · {quarters.of} WOD con parciales
          </p>
          <div className="mt-2 grid h-24 grid-cols-4 items-end gap-2">
            {quarters.speed.map((v, i) => (
              <div key={i} className="flex h-full flex-col justify-end gap-1">
                <span className="num text-center text-[11px] text-neutral-400">{Math.round(v * 100)}</span>
                <span className={`block rounded-md ${v >= 0.93 ? 'bg-info' : v >= 0.85 ? 'bg-warn' : 'bg-bad'}`} style={{ height: `${Math.max(8, v * 100 - 20)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-4 gap-2 text-center text-[11px] text-neutral-500">
            <span>1.º</span>
            <span>2.º</span>
            <span>3.º</span>
            <span>4.º</span>
          </div>
        </>
      )}
    </section>
  );
}

function Detail({ detail, periodLabel, onBack }: { detail: ScanDetail; periodLabel: string; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-3" data-testid="scan-detail">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Volver a la lista" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white" data-testid="scan-back">
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold leading-tight text-white">{detail.label}</p>
          <p className="text-[11px] text-neutral-400">
            {detail.count} WOD en {periodLabel}
          </p>
        </div>
        <Pill verdict={detail.verdict} missing={detail.missing} />
      </div>
      <Figures signals={detail.signals} />
      <Quarters quarters={detail.quarters} />
      {detail.brake && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] p-3.5" data-testid="scan-brake">
          <div className="min-w-0">
            <p className="text-[11px] text-neutral-400">Lo que más te frena</p>
            <p className="text-sm font-semibold text-white">{detail.brake.name}</p>
          </div>
          <p className="shrink-0 text-right text-[11px] text-neutral-400">
            {detail.brake.why === 'cede' ? 'cede al final' : 'escalado'} en {detail.brake.n} de {detail.brake.of}
          </p>
        </div>
      )}
      {detail.advice && (
        <div className="rounded-2xl bg-info/10 p-3.5" data-testid="scan-advice">
          <p className="text-[11px] font-semibold text-info">Qué haría</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-white">{detail.advice}</p>
          <p className="mt-1 text-[11px] text-neutral-400">Es solo un consejo: tu programación no cambia.</p>
        </div>
      )}
      <section aria-label="Tus últimos">
        <p className="text-[11px] text-neutral-500">Tus últimos</p>
        <ul className="divide-y divide-white/[0.06]">
          {detail.recent.map((r, i) => (
            <li key={`${r.date}-${i}`} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="num block text-[13px] font-semibold text-white">
                  {shortDate(r.date)} · {r.value ?? 'sin resultado'}
                </span>
                <span className="block truncate text-[11px] text-neutral-500">{r.movements}</span>
              </span>
              <span className={`shrink-0 text-[11px] ${r.tag === 'Rx' ? 'text-neutral-400' : 'text-warn'}`}>{r.tag}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** El chip «WOD» del Escáner: cuánto entrenas cada tipo de WOD y en cuál bajas; al tocar un tipo, por qué. */
export function ScanWodPanel({ profile, history, todayIso }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string }) {
  const [period, setPeriod] = useState<ScanPeriod>('3m');
  const [dimension, setDimension] = useState<ScanDimension>('scheme');
  const [open, setOpen] = useState<{ dimension: ScanDimension; type: string } | null>(null);
  const facts = useMemo(() => allWodFacts(profile, history), [profile, history]);
  const scan = useMemo(() => buildWodScan(facts, todayIso, period), [facts, todayIso, period]);
  const detail = useMemo(() => (open ? wodScanDetail(facts, todayIso, period, open.dimension, open.type) : null), [facts, todayIso, period, open]);
  const days = SCAN_PERIODS.find((p) => p.id === period)!.days;
  const periodLabel = SCAN_PERIODS.find((p) => p.id === period)!.label;
  // El periodo pide más atrás de lo que hay guardado: se dice desde cuándo hay datos.
  const shortData = scan.since !== null && scan.since > addDaysIso(todayIso, -days + 7);

  if (detail) return <Detail detail={detail} periodLabel={periodLabel} onBack={() => setOpen(null)} />;

  const rows = scan.rows[dimension];
  const unknown = scan.unknown[dimension];
  return (
    <div className="flex flex-col gap-3" data-testid="scan-wod">
      <Choice items={SCAN_PERIODS} active={period} onChange={setPeriod} label="Periodo" />
      {scan.total === 0 ? (
        <p className="rounded-2xl bg-white/[0.04] p-4 text-[13px] leading-relaxed text-neutral-400" data-testid="scan-empty">
          Todavía no hay WODs en este periodo. Cuando cierres una sesión con WOD, aparecerá aquí.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2 py-1" data-testid="scan-counters">
            <Counter value={scan.total} label="WOD" />
            <Counter value={scan.reference} label="Referencia" />
            <Counter value={scan.repeated} label="Repetidos" />
            <Counter value={scan.records} label="Marcas" />
          </div>
          {shortData && <p className="-mt-1 text-center text-[11px] text-neutral-500">Con datos desde el {shortDate(scan.since!)}.</p>}
          {scan.weakest ? (
            <button type="button" onClick={() => setOpen({ dimension: scan.weakest!.dimension, type: scan.weakest!.type })} className="flex w-full items-center gap-3 rounded-2xl bg-bad/10 p-3.5 text-left" data-testid="scan-weakest">
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-bad">Donde más flojeas</span>
                <span className="block text-sm font-semibold leading-snug text-white">{scan.weakest.title}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-bad" aria-hidden="true" />
            </button>
          ) : (
            <p className="rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-snug text-neutral-300" data-testid="scan-reading">
              {scan.judged < 3
                ? `Todavía te estoy leyendo: ${scan.judged === 0 ? 'ningún WOD tiene' : `solo ${scan.judged} WOD ${scan.judged === 1 ? 'tiene' : 'tienen'}`} datos para juzgar (resultado con objetivo, repetido, escalado o parciales).`
                : 'Ningún tipo de WOD destaca como flojo en este periodo.'}
            </p>
          )}
          <Choice items={SCAN_DIMENSIONS} active={dimension} onChange={setDimension} label="Clasificar por" />
          {rows.map((row) => (
            <Row key={row.id} row={row} onOpen={() => setOpen({ dimension, type: row.id })} />
          ))}
          <p className="text-[11px] leading-snug text-neutral-500">
            La barra es cuánto lo entrenas; la etiqueta, cómo rindes.{unknown > 0 ? ` ${unknown} WOD sin datos para clasificarlos así.` : ''} Los WOD escritos a mano no entran.
          </p>
        </>
      )}
    </div>
  );
}
