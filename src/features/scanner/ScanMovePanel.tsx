import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { AthleteProfile, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { buildMoveScan, MOVE_MIN_KNOWN, moveScanDetail, type MoveBar, type MoveDetail, type MoveRow, type MoveScan, type MoveVerdict } from '../../engine/moveScan';
import { addDaysIso } from '../../engine/periodization';
import { allWodFacts } from '../../engine/wodFacts';
import { buildWorkGoal, workGoalFor } from '../../engine/wodMovements';
import { SCAN_PERIODS, type ScanPeriod } from '../../engine/wodScan';
import { Choice, Counter, shortDate, Square } from './shared';

const VERDICT: Record<MoveVerdict, { text: string; fill: string; ink: string; pill: string }> = {
  frena: { text: 'Te frena', fill: 'bg-bad', ink: 'text-bad', pill: 'bg-bad/15 text-bad' },
  vigilar: { text: 'A vigilar', fill: 'bg-warn', ink: 'text-warn', pill: 'bg-warn/15 text-warn' },
  bien: { text: 'Va bien', fill: 'bg-good', ink: 'text-good', pill: 'bg-good/15 text-good' },
  faltan: { text: 'Faltan datos', fill: 'bg-neutral-600', ink: 'text-neutral-400', pill: 'border border-dashed border-white/25 text-neutral-400' },
};

function Pill({ verdict }: { verdict: MoveVerdict }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${VERDICT[verdict].pill}`} data-testid="move-verdict" data-verdict={verdict}>
      {VERDICT[verdict].text}
    </span>
  );
}

/** Un grupo de movimientos en una barra: el ancho es cuántas veces sale cada uno y el color, si te frena. */
function Bar({ bar, onOpen }: { bar: MoveBar; onOpen: (id: string) => void }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label={bar.label} data-testid={`scan-move-bar-${bar.domain}`}>
      <p className="text-[13px] font-bold text-white">{bar.label}</p>
      <div className="mt-2 flex h-[22px] gap-0.5 overflow-hidden rounded-[7px]" aria-hidden="true">
        {bar.items.map((r) => (
          <span key={r.id} className={`min-w-[3px] ${VERDICT[r.verdict].fill}`} style={{ flexGrow: r.times, flexBasis: 0 }} />
        ))}
        {bar.others && <span className="min-w-[3px] bg-white/10" style={{ flexGrow: bar.others.times, flexBasis: 0 }} />}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3">
        {bar.items.map((r) => (
          <button key={r.id} type="button" onClick={() => onOpen(r.id)} className="inline-flex min-h-8 items-center gap-1.5 text-left text-[11px] text-neutral-300" data-testid={`scan-move-item-${r.id}`} data-verdict={r.verdict}>
            <Square className={VERDICT[r.verdict].fill} />
            {r.name}
            <b className="num font-bold text-white">{r.share} %</b>
            <span className="sr-only">: {VERDICT[r.verdict].text}</span>
          </button>
        ))}
        {bar.others && (
          <span className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap text-[11px] text-neutral-500">
            <Square className="bg-white/10" />
            Otros {bar.others.count} <b className="num font-bold">{bar.others.share} %</b>
          </span>
        )}
      </div>
    </section>
  );
}

function Attention({ rows, onOpen }: { rows: MoveRow[]; onOpen: (id: string) => void }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Lo que hay que mirar" data-testid="scan-move-attention">
      <p className="text-[13px] font-bold text-white">Lo que hay que mirar</p>
      <ul className="divide-y divide-white/[0.06]">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen(r.id)} className="flex w-full items-center gap-2.5 py-2.5 text-left" data-testid={`scan-move-row-${r.id}`}>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-white">{r.name}</span>
                <span className="block text-[11px] leading-snug text-neutral-400">{r.reason}</span>
              </span>
              <Pill verdict={r.verdict} />
            </button>
          </li>
        ))}
      </ul>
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

/** «Trabajarlo»: crea un objetivo normal solo si lo confirmas. */
function Work({ id, goals, todayIso, onCreate }: { id: string; goals: Goal[]; todayIso: string; onCreate: (goal: Goal) => void }) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'done'>('idle');
  const work = workGoalFor(id);
  if (!work) return null;
  if (step === 'done') return <p className="text-[13px] font-semibold text-good">Objetivo creado. Lo tienes en Objetivos.</p>;
  if (goals.some((g) => g.movementId === work.movementId && g.targetDate >= todayIso)) return <p className="text-xs text-neutral-400">Ya tienes un objetivo abierto para esto.</p>;
  if (step === 'idle') {
    return (
      <button type="button" onClick={() => setStep('confirm')} className="min-h-11 rounded-full border border-white/20 px-4 text-[13px] font-bold text-white hover:bg-white/5" data-testid="scan-move-work">
        Trabajarlo
      </button>
    );
  }
  return (
    <div className="rounded-2xl bg-white/[0.04] p-3.5 text-xs leading-relaxed text-neutral-300">
      {work.summary} Lo quitas cuando quieras en Objetivos.
      <div className="mt-2.5 flex gap-2">
        <button
          type="button"
          onClick={() => {
            const goal = buildWorkGoal(id, todayIso);
            if (!goal) return;
            onCreate(goal);
            setStep('done');
          }}
          className="rounded-full bg-brand-orange px-4 py-2 text-xs font-semibold text-black hover:bg-brand-orange-dark"
          data-testid="scan-move-work-apply"
        >
          Aplicar
        </button>
        <button type="button" onClick={() => setStep('idle')} className="rounded-full border border-brand-border px-4 py-2 text-xs text-neutral-300">
          Ahora no
        </button>
      </div>
    </div>
  );
}

const kg = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });

function Detail({ detail, periodLabel, goals, todayIso, onBack, onCreateWorkGoal }: { detail: MoveDetail; periodLabel: string; goals: Goal[]; todayIso: string; onBack: () => void; onCreateWorkGoal: (goal: Goal) => void }) {
  const { scaled, weak, bad, load, marks } = detail;
  const asWritten = scaled.of - scaled.n;
  return (
    <div className="flex flex-col gap-3" data-testid="scan-move-detail">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Volver a la lista" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white" data-testid="scan-move-back">
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold leading-tight text-white">{detail.name}</p>
          <p className="text-[11px] text-neutral-400">
            {detail.times} {detail.times === 1 ? 'vez' : 'veces'} en {periodLabel}
          </p>
        </div>
        <Pill verdict={detail.verdict} />
      </div>
      <p className="text-[13px] leading-snug text-neutral-300">{detail.reason.charAt(0).toUpperCase() + detail.reason.slice(1)}.</p>
      <div className="grid grid-cols-2 gap-2">
        <Figure value={scaled.of === 0 ? '—' : `${asWritten} de ${scaled.of}`} label="como estaba escrito" tone={scaled.of > 0 && asWritten === scaled.of ? 'text-good' : undefined} />
        <Figure value={scaled.n === 0 ? '0' : String(scaled.n)} label={detail.swapped === 0 ? 'bajando el peso' : detail.weight === 0 ? 'cambiándolo por otro' : `escalado (${detail.weight} peso, ${detail.swapped} cambio)`} tone={scaled.n > 0 ? 'text-warn' : undefined} />
        <Figure value={weak.of === 0 ? '—' : `${weak.n} de ${weak.of}`} label={weak.of === 0 ? 'sin parciales por movimiento' : 'fue lo que más cedió'} tone={weak.n >= 2 ? 'text-bad' : undefined} />
        <Figure value={bad.of === 0 ? '—' : `${bad.n} de ${bad.of}`} label={bad.of === 0 ? 'sin WOD que juzgar' : 'WOD flojos donde salió'} tone={detail.badLinked ? 'text-bad' : undefined} />
      </div>
      {load && (
        <section className="rounded-2xl bg-white/[0.04] p-3.5" aria-label="Tu peso" data-testid="scan-move-load">
          <p className="text-[11px] text-neutral-400">La última vez que bajaste el peso</p>
          <p className="num text-xl font-bold text-white">
            {kg(load.usedKg)} kg{load.rxKg ? <span className="text-sm font-semibold text-neutral-400"> de {kg(load.rxKg)} kg</span> : null}
          </p>
          {load.rxKg && (
            <div className="mt-1.5 h-[7px] rounded-full bg-white/10" aria-hidden="true">
              <span className="block h-full rounded-full bg-warn" style={{ width: `${Math.min(100, (100 * load.usedKg) / load.rxKg)}%` }} />
            </div>
          )}
          {load.firstKg !== null && load.firstKg !== load.usedKg && <p className="mt-1.5 text-[11px] text-neutral-400">La primera de este periodo fueron {kg(load.firstKg)} kg.</p>}
        </section>
      )}
      {detail.substitute && <p className="rounded-2xl bg-white/[0.04] p-3.5 text-[13px] text-neutral-300">Cuando lo cambias, sueles hacer {detail.substitute.toLowerCase()}.</p>}
      {marks.length > 1 && (
        <section className="rounded-2xl bg-white/[0.04] p-3.5" aria-label="Las últimas veces">
          <p className="text-[11px] text-neutral-400">Las últimas veces, de la más antigua a la última</p>
          <div className="mt-2 flex gap-1.5">
            {marks.map((ok, i) => (
              <span key={i} className={`h-6 flex-1 rounded-md ${ok ? 'bg-good' : 'bg-warn'}`} role="img" aria-label={ok ? 'como escrito' : 'escalado'} />
            ))}
          </div>
          <p className="mt-1.5 flex gap-3 text-[11px]">
            <span className="text-good">Como escrito</span>
            <span className="text-warn">Escalado</span>
          </p>
        </section>
      )}
      {detail.advice && (
        <div className="rounded-2xl bg-info/10 p-3.5" data-testid="scan-move-advice">
          <p className="text-[11px] font-semibold text-info">Qué haría</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-white">{detail.advice}</p>
          <p className="mt-1 text-[11px] text-neutral-400">Es solo un consejo: tu programación no cambia.</p>
        </div>
      )}
      {(detail.verdict === 'frena' || detail.verdict === 'vigilar') && <Work id={detail.id} goals={goals} todayIso={todayIso} onCreate={onCreateWorkGoal} />}
      <section aria-label="Tus últimos">
        <p className="text-[11px] text-neutral-500">Tus últimos</p>
        <ul className="divide-y divide-white/[0.06]">
          {detail.recent.map((r, i) => (
            <li key={`${r.date}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
              <span className="num text-[13px] font-semibold text-white">
                {shortDate(r.date)} · {r.value ?? 'sin resultado'}
              </span>
              <span className={`shrink-0 text-right text-[11px] ${r.tone === 'warn' ? 'text-warn' : 'text-neutral-400'}`}>{r.tag}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function List({ scan, onOpen }: { scan: MoveScan; onOpen: (id: string) => void }) {
  const known = scan.bars.some((b) => b.items.some((r) => r.verdict !== 'faltan'));
  return (
    <>
      <div className="grid grid-cols-4 gap-2 py-1" data-testid="scan-move-counters">
        <Counter value={scan.wods} label="WOD" />
        <Counter value={scan.movements} label="Movimientos" />
        <Counter value={scan.brakes} label="Te frenan" />
        <Counter value={scan.watch} label="A vigilar" />
      </div>
      {scan.top ? (
        <button type="button" onClick={() => onOpen(scan.top!.id)} className="flex w-full items-center gap-3 rounded-2xl bg-bad/10 p-3.5 text-left" data-testid="scan-move-top">
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold text-bad">El que más te frena</span>
            <span className="block text-sm font-semibold leading-snug text-white">
              {scan.top.name}: {scan.top.reason}
            </span>
          </span>
          <ChevronRight size={16} className="shrink-0 text-bad" aria-hidden="true" />
        </button>
      ) : (
        <p className="rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-snug text-neutral-300" data-testid="scan-move-reading">
          {known ? 'Ningún movimiento te está frenando en este periodo.' : `Todavía te estoy leyendo: para opinar de un movimiento necesito verlo ${MOVE_MIN_KNOWN} veces, con lo escalado dicho al cerrar la sesión.`}
        </p>
      )}
      {scan.attention.length > 0 && <Attention rows={scan.attention} onOpen={onOpen} />}
      <div className="flex flex-wrap gap-x-3 gap-y-1 px-1">
        {(['bien', 'vigilar', 'frena', 'faltan'] as const).map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5 text-[11px] text-neutral-400">
            <Square className={VERDICT[v].fill} />
            {VERDICT[v].text}
          </span>
        ))}
      </div>
      {scan.bars.map((bar) => (
        <Bar key={bar.domain} bar={bar} onOpen={onOpen} />
      ))}
    </>
  );
}

/** El chip «Movimientos» del Escáner: cuál te frena en los WOD, cuánto sale cada uno y cuáles hace tiempo que no tocas. */
export function ScanMovePanel({ profile, history, todayIso, onCreateWorkGoal }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string; onCreateWorkGoal: (goal: Goal) => void }) {
  const [period, setPeriod] = useState<ScanPeriod>('3m');
  const [open, setOpen] = useState<string | null>(null);
  const facts = useMemo(() => allWodFacts(profile, history), [profile, history]);
  const scan = useMemo(() => buildMoveScan(facts, todayIso, period), [facts, todayIso, period]);
  const detail = useMemo(() => (open ? moveScanDetail(facts, todayIso, period, open) : null), [facts, todayIso, period, open]);
  const days = SCAN_PERIODS.find((p) => p.id === period)!.days;
  const periodLabel = SCAN_PERIODS.find((p) => p.id === period)!.label;
  // El periodo pide más atrás de lo que hay guardado: se dice desde cuándo hay datos.
  const shortData = scan.since !== null && scan.since > addDaysIso(todayIso, -days + 7);

  if (detail) return <Detail key={detail.id} detail={detail} periodLabel={periodLabel} goals={profile.goals} todayIso={todayIso} onBack={() => setOpen(null)} onCreateWorkGoal={onCreateWorkGoal} />;

  return (
    <div className="flex flex-col gap-3" data-testid="scan-move">
      <Choice items={SCAN_PERIODS} active={period} onChange={setPeriod} label="Periodo" />
      {shortData && <p className="-mb-1 text-center text-[11px] text-neutral-500">Con datos desde el {shortDate(scan.since!)}.</p>}
      {scan.wods === 0 ? (
        <p className="rounded-2xl bg-white/[0.04] p-4 text-[13px] leading-relaxed text-neutral-400" data-testid="scan-move-empty">
          Todavía no hay WODs en este periodo. Cuando cierres una sesión con WOD, sus movimientos aparecerán aquí.
        </p>
      ) : (
        <List scan={scan} onOpen={setOpen} />
      )}
      {scan.stale.length > 0 && (
        <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Hace tiempo que no los tocas" data-testid="scan-move-stale">
          <p className="text-[13px] font-bold text-white">Hace tiempo que no los tocas</p>
          <ul className="divide-y divide-white/[0.06]">
            {scan.stale.map((m) => (
              <li key={m.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0 text-[13px] text-neutral-200">{m.name}</span>
                <span className="num shrink-0 text-[11px] text-neutral-400">hace {Math.round(m.days / 7)} semanas</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-[11px] leading-snug text-neutral-500">Sale solo de tus WOD. El ancho es cuánto sale cada movimiento; el color, si te frena. Un WOD escalado sin decir qué no cuenta para los porcentajes de escalado.</p>
    </div>
  );
}
