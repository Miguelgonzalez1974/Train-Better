import { useEffect, useState, type ReactNode } from 'react';
import { Check, CircleAlert } from 'lucide-react';
import type { AcwrResult } from '../../engine/loadMetrics';
import type { DayAdvice } from '../../engine/dayAdvice';
import { dayBalance, type DayBalance } from '../../engine/dayBalance';
import type { ReadinessScore } from '../../engine/readinessScore';
import { isTraining, type DayEnergy } from './dayEnergy';
import { ACCENT as EFFORT, OVER, PLAN, type StrainView } from './StrainRing';
import type { ExplainId } from '../../engine/explainNumbers';
import { ZONE_WORD } from './loadWords';

/** El color de la preparación: los mismos tramos que recoveryColor, con tonos propios del aro (en el tema claro, más cercanos a los del oscuro). */
function ringPrepColor(score: number): string {
  return score >= 65 ? 'rgb(var(--c-ring-good))' : score <= 40 ? 'rgb(var(--c-ring-low))' : 'rgb(var(--c-ring-mid))';
}
/** Variable de color de cada zona de carga (para componer `rgb(var(...) / alfa)` donde haga falta). */
export const ZONE_TOKEN: Record<AcwrResult['zone'], string> = {
  baja: '--c-state-cool',
  optima: '--c-state-good',
  moderada: '--c-state-mid',
  alta: '--c-state-low',
};
export const ZONE_COLOR: Record<AcwrResult['zone'], string> = {
  baja: `rgb(var(${ZONE_TOKEN.baja}))`,
  optima: `rgb(var(${ZONE_TOKEN.optima}))`,
  moderada: `rgb(var(${ZONE_TOKEN.moderada}))`,
  alta: `rgb(var(${ZONE_TOKEN.alta}))`,
};
/** La palabra bajo la cifra de Preparación (las mismas del apartado Preparación: con ganas / normal / cansado). */
const PREP_WORD: Record<NonNullable<ReadinessScore['level']>, string> = { alta: 'Con ganas', normal: 'Normal', baja: 'Cansado' };

/** Los anillos: el círculo entero son 100 puntos. */
const R = 42;
const STROKE = 9;
/** El anillo de dentro de la energía («tras entrenar»): más fino y más cerca del centro. */
const R_INNER = 31;
const STROKE_INNER = 5;
/** La banda del objetivo de esfuerzo: un borde fino por fuera del anillo. */
const OBJECTIVE_R = 47.5;
const OBJECTIVE_W = 2.5;

const STRONG = 'font-semibold text-neutral-100';

/** La frase de debajo del anillo, en lenguaje natural: dónde estás frente a tu objetivo y qué hacer con ello. */
function sentence(strain: StrainView, isToday: boolean): ReactNode {
  const { target, real, planned, fit, status } = strain;
  const range = (
    <strong className={STRONG}>
      {target.low}–{target.high}
    </strong>
  );
  let first: ReactNode;
  if (real !== null) {
    if (status === 'dentro')
      first = (
        <>
          {isToday ? 'Has cerrado el día' : 'Cerraste el día'} con <strong className={STRONG}>{real}</strong> de esfuerzo, dentro de tu objetivo ({range}).
        </>
      );
    else if (status === 'por-debajo')
      first = (
        <>
          {isToday ? 'Has cerrado' : 'Cerraste'} con <strong className={STRONG}>{real}</strong>, por debajo de tu objetivo ({range}): había margen.
        </>
      );
    else
      first = (
        <>
          {isToday ? 'Has llegado' : 'Llegaste'} a <strong className={STRONG}>{real}</strong>, <strong className={STRONG}>{real - target.high}</strong> por encima de tu objetivo ({range}).
          {isToday ? ' Mañana, con cuidado.' : ''}
        </>
      );
  } else if (planned && fit) {
    if (fit.fit === 'dentro')
      first = (
        <>
          Con <strong className={STRONG}>~{planned.strain}</strong> de esfuerzo previsto, la sesión de hoy encaja con tu objetivo ({range}).
        </>
      );
    else if (fit.fit === 'se-pasa')
      first = (
        <>
          La sesión de hoy se pasa <strong className={STRONG}>{fit.diff}</strong> de tu objetivo ({range}). Puedes ajustarla.
        </>
      );
    else first = <>La sesión de hoy te deja margen sobre tu objetivo ({range}).</>;
  } else if (isToday) {
    first = <>Hoy no hay sesión prevista. Si entrenas, tu objetivo es {range}.</>;
  } else {
    first = <>Ese día no registraste sesión. Tu objetivo habría sido {range}.</>;
  }

  return first;
}

const ADVICE_COLOR: Record<DayAdvice['tone'], string> = {
  good: 'rgb(var(--c-state-good))',
  mid: 'rgb(var(--c-state-mid))',
  bad: 'rgb(var(--c-state-low))',
  info: 'rgb(var(--c-state-cool))',
  gold: 'rgb(var(--c-brand-gold))',
};

/**
 * El cierre del día: con qué esfuerzo previsto se partía y cuál fue el real, en una barra de 0 a 100 con el objetivo como banda y
 * la marca de lo previsto.
 */
export function BalanceBox({ balance, target, isToday, notDone }: { balance: DayBalance; target: { low: number; high: number }; isToday: boolean; notDone?: string | null }) {
  const over = balance.tone === 'mid';
  const color = over ? OVER : ADVICE_COLOR[balance.tone];
  const { planned, real, diff } = balance;
  const sign = diff > 0 ? '+' : '−';
  return (
    <div className="mx-auto mt-5 max-w-[26rem] rounded-[14px] border border-white/10 bg-white/[0.06] px-3.5 py-3 text-[13px] leading-relaxed text-neutral-300">
      <div className="flex items-start gap-2.5">
        <span
          className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
          aria-hidden="true"
        >
          {over ? <CircleAlert size={14} strokeWidth={2.75} /> : <Check size={14} strokeWidth={2.75} />}
        </span>
        <p>
          <strong className="font-bold" style={{ color }}>
            {balance.lead}
          </strong>{' '}
          Partías con <strong className="font-semibold" style={{ color: PLAN }}>~{planned}</strong> de esfuerzo y {isToday ? 'has hecho' : 'hiciste'} <strong className={STRONG}>{real}</strong>
          {diff === 0 ? ' (justo lo previsto).' : ` (${sign}${Math.abs(diff)}).`}
        </p>
      </div>
      <div className="relative mx-0.5 mb-1.5 mt-8 h-2 rounded-full bg-white/[0.08]" role="img" aria-label={`Previsto ${planned}, hecho ${real}, objetivo ${target.low} a ${target.high}`}>
        <div className="absolute -bottom-1 -top-1 rounded-md border-[1.5px]" style={{ left: `${target.low}%`, width: `${target.high - target.low}%`, borderColor: 'rgb(var(--c-white) / 0.8)' }} />
        <div className="absolute bottom-0 left-0 top-0 rounded-full" style={{ width: `${Math.min(100, real)}%`, backgroundColor: over ? OVER : EFFORT }} />
        <div className="absolute -bottom-[5px] -top-[5px] w-0 border-l-2 border-dashed" style={{ left: `${Math.min(100, planned)}%`, borderColor: PLAN }}>
          <span className="absolute -top-[17px] left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold" style={{ color: PLAN }}>previsto {planned}</span>
        </div>
      </div>
      <div className="mx-0.5 flex justify-between text-[10px] text-neutral-500">
        <span>0</span>
        <span>
          objetivo {target.low}–{target.high}
        </span>
        <span>100</span>
      </div>
      {notDone && <p className="mt-3 border-t border-white/[0.08] pt-3 text-[12.5px] font-semibold text-neutral-300">{notDone}</p>}
    </div>
  );
}

/** El signo de la energía: más pequeño que la cifra a la que acompaña. */
function Percent() {
  return <span className="ml-px text-[0.52em] font-semibold">%</span>;
}

/** Un tramo del aro, de `from` a `to` puntos (0 a 100), empezando arriba. */
function Arc({ from, to, color, opacity = 1, show, r = R, width = STROKE }: { from: number; to: number; color: string; opacity?: number; show: boolean; r?: number; width?: number }) {
  const around = 2 * Math.PI * r;
  const length = show ? (Math.max(0, to - from) / 100) * around : 0;
  return (
    <circle
      cx="50"
      cy="50"
      r={r}
      fill="none"
      strokeWidth={width}
      stroke={color}
      style={{ stroke: color }}
      opacity={opacity}
      strokeDasharray={`${length} ${around}`}
      strokeDashoffset={-((from / 100) * around)}
      className="transition-[stroke-dasharray] duration-[900ms] ease-out motion-reduce:transition-none"
    />
  );
}

/**
 * El estado del día en tres anillos. En el centro, la energía: lo fuerte es lo que te queda, el tramo suave lo que ya no tienes de la energía con la
 * que saliste y, dentro, un anillo fino con la que te quedaría tras entrenar. A la izquierda la preparación de la mañana (que no cambia) y la carga;
 * a la derecha el esfuerzo del día, con el objetivo como borde y la marca de lo previsto. Tocar un anillo le pregunta a Rex de dónde sale.
 */
export function DayRing({
  readiness,
  acwr,
  strain,
  energy,
  start,
  notDone,
  dayKey,
  resting = false,
  isToday,
  onAsk,
  hintPending,
  onHintSeen,
}: {
  /** Rex aún no ha avisado de que los aros se tocan (lo dice el globo de la esquina): el aro late un par de veces. */
  hintPending: boolean;
  /** Se tocó algo por primera vez: la pista ya no hace falta. */
  onHintSeen: () => void;
  readiness: ReadinessScore;
  acwr: AcwrResult;
  strain: StrainView;
  /** El día contado en energía (ver `dayEnergy.ts`). */
  energy: DayEnergy;
  /** Con qué se partió un día pasado (esfuerzo previsto anotado): «partías con X y hiciste Y». */
  start?: { planned: number | null } | null;
  /** Lo que no se hizo de la sesión ya cerrada, en una frase ("Sin el WOD, por la molestia."); null si se hizo todo. */
  notDone?: string | null;
  /** El día que se enseña: al cambiar, el aro se vuelve a llenar. */
  dayKey: string;
  /** Hoy es un descanso elegido: no hay esfuerzo previsto que enseñar. */
  resting?: boolean;
  isToday: boolean;
  /** Tocar el aro o un número es preguntar a Rex de dónde sale: el Dashboard abre el panel de Rex con esa pregunta y su respuesta. */
  onAsk: (id: ExplainId) => void;
}) {
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    setFilled(false);
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, [dayKey]);
  const ask = (id: ExplainId) => {
    onAsk(id);
    if (hintPending) onHintSeen();
  };

  const { total } = readiness;
  const prepTint = total !== null ? ringPrepColor(total) : undefined;
  const hasLoad = acwr.acwr !== null && !acwr.coldStart;
  const { target, planned } = strain;
  const trained = energy.items.some((i) => i.done && isTraining(i));
  const effort = trained ? energy.effort : strain.real;
  const over = effort !== null && effort > target.high;
  const plannedValue = planned?.strain ?? null;
  const estimated = isToday && readiness.estimated && !trained && energy.gained === 0;
  const now = energy.shown;
  const word = now === null ? 'Sin datos' : estimated ? 'Estimada' : 'Energía';
  /** Con cuánta se salió, si ya queda menos: es el tramo suave del aro. */
  const started = now !== null && !estimated && energy.morning !== null && energy.morning > now ? energy.morning : null;
  const prepEstimated = isToday && readiness.estimated;
  /** Con cuánta energía acabarías tras lo que queda por entrenar hoy: el anillo de dentro. Solo hoy y con la energía ya calculada. */
  const projected = isToday && !estimated && now !== null && energy.pending > 0 ? energy.shownProjected : null;
  const balance = !isToday && start ? dayBalance({ planned: start.planned, real: strain.real, target, status: strain.status, isToday, prepMorning: null, prepNow: total }) : null;

  return (
    <section>
      {/* Los tres anillos: preparación (cómo vienes), energía (cuánto te queda; el interior, con cuánta acabarías tras entrenar) y esfuerzo (lo hecho frente a tu objetivo). */}
      <div className="mx-auto grid max-w-[26rem] grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-x-2">
        {/* Anillo de la preparación */}
        <div className="flex items-center justify-center self-center">
          <button
            type="button"
            onClick={() => ask('preparacion')}
            aria-label={total === null ? 'Preparación sin datos. Rex lo explica' : `Preparación ${total} %. Rex lo explica`}
            className="relative aspect-square w-full max-w-[6.5rem] rounded-full"
          >
            <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
              <g transform="rotate(-90 50 50)">
                <circle cx="50" cy="50" r={R} fill="none" strokeWidth={STROKE} className="stroke-white/[0.07]" />
                {total !== null && prepTint && <Arc from={0} to={total} color={prepTint} opacity={prepEstimated ? 0.6 : 1} show={filled} />}
              </g>
            </svg>
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="num text-[clamp(1.2rem,6vw,1.6rem)] font-semibold leading-none tracking-tight" style={{ color: prepTint }} data-testid="prep-number">
                {total !== null ? (
                  <>
                    {prepEstimated ? '~' : ''}
                    {total}
                    <Percent />
                  </>
                ) : (
                  '—'
                )}
              </span>
            </span>
          </button>
        </div>

        {/* El anillo de la energía (con el de «tras entrenar» dentro) */}
        <div className="flex items-center justify-center self-center">
          <button
            type="button"
            onClick={() => ask('energia')}
            aria-label={
              now === null
                ? 'Energía sin datos. Rex lo explica'
                : `Energía ${now} %${started === null ? '' : `, has salido con ${started} %`}${projected !== null ? `, tras entrenar ${projected} %` : ''}. Rex lo explica`
            }
            className={`relative aspect-square w-full max-w-[10rem] rounded-full ${hintPending ? 'animate-ring-hint motion-reduce:animate-none' : ''}`}
            data-testid="energy-ring"
          >
            <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
              <g transform="rotate(-90 50 50)">
                <circle cx="50" cy="50" r={R} fill="none" strokeWidth={STROKE} className="stroke-white/[0.07]" />
                {now !== null && estimated && <circle cx="50" cy="50" r={R} fill="none" strokeWidth={STROKE} strokeDasharray="1.6 3" pathLength={100 * 4.6} style={{ stroke: 'rgb(var(--c-white) / 0.28)' }} />}
                {now !== null && !estimated && (
                  <>
                    <Arc from={0} to={now} color="rgb(var(--c-white))" show={filled} />
                    {started !== null && <Arc from={now} to={started} color="rgb(var(--c-white))" opacity={0.28} show={filled} />}
                  </>
                )}
                {projected !== null && (
                  <>
                    <circle cx="50" cy="50" r={R_INNER} fill="none" strokeWidth={STROKE_INNER} className="stroke-white/[0.07]" />
                    <Arc from={0} to={projected} color={PLAN} r={R_INNER} width={STROKE_INNER} show={filled} />
                  </>
                )}
              </g>
            </svg>
            <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="num text-[clamp(1.7rem,8vw,2.4rem)] font-bold leading-none tracking-tight text-white" data-testid="energy-number">
                {now === null ? (
                  '—'
                ) : (
                  <>
                    {estimated ? '~' : ''}
                    {now}
                    <Percent />
                  </>
                )}
              </span>
              <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-500">{word}</span>
            </span>
          </button>
        </div>

        {/* El anillo del esfuerzo: lo hecho, la banda del objetivo como borde y, antes de entrenar, la marca de lo previsto */}
        <div className="flex items-center justify-center self-center">
          <button
            type="button"
            onClick={() => ask(effort === null ? 'esfuerzo' : 'realizado')}
            aria-label={`Esfuerzo ${effort ?? 0}, objetivo ${target.low} a ${target.high}. Rex lo explica`}
            className="relative aspect-square w-full max-w-[6.5rem] rounded-full"
          >
            <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
              <g transform="rotate(-90 50 50)">
                <circle cx="50" cy="50" r={R} fill="none" strokeWidth={STROKE} className="stroke-white/[0.07]" />
                <Arc from={0} to={Math.min(100, effort ?? 0)} color={over ? OVER : EFFORT} show={filled} />
                {!resting && strain.real === null && plannedValue !== null && (
                  <Arc from={Math.max(0, Math.min(100, plannedValue) - 1.2)} to={Math.min(100, plannedValue) + 1.2} color={PLAN} width={STROKE + 5} show={filled} />
                )}
                <Arc from={target.low} to={target.high} color="rgb(var(--c-white) / 0.85)" r={OBJECTIVE_R} width={OBJECTIVE_W} show={filled} />
              </g>
            </svg>
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="num text-[clamp(1.2rem,6vw,1.6rem)] font-semibold leading-none tracking-tight" style={{ color: over ? OVER : EFFORT }} data-testid="effort-number">
                {effort ?? 0}
              </span>
            </span>
          </button>
        </div>

        {/* Lo que dice cada anillo, debajo */}
        <div className="flex flex-col items-center text-center">
          <button onClick={() => ask('preparacion')} className="-mx-1 mt-2 flex flex-col items-center px-1 py-0.5">
            <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.03em]" style={{ color: prepTint }}>
              Preparación
            </span>
            {total !== null && readiness.level && (
              <span className="text-[11px] font-semibold leading-tight" style={{ color: prepTint }} data-testid="prep-word">
                {PREP_WORD[readiness.level]}
              </span>
            )}
          </button>
          {hasLoad ? (
            <button onClick={() => ask('carga')} className="-mx-1 mt-1.5 flex items-center gap-1 px-1 py-0.5 text-[11px] font-semibold text-neutral-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLOR[acwr.zone] }} />
              Carga {ZONE_WORD[acwr.zone].toLowerCase()}
            </button>
          ) : (
            total === null && <span className="mt-1.5 text-[11px] text-neutral-600">Sin datos</span>
          )}
        </div>

        <div className="flex flex-col items-center text-center">
          {projected !== null && (
            <button onClick={() => ask('energia')} className="-mx-1 mt-2 flex flex-col items-center px-1 py-0.5" data-testid="energy-projected">
              <span className="whitespace-nowrap text-[11px] text-neutral-400">tras entrenar</span>
              <span className="num text-sm font-semibold" style={{ color: PLAN }}>
                ~{projected} %
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col items-center text-center">
          <button onClick={() => ask(effort === null ? 'esfuerzo' : 'realizado')} className="-mx-1 mt-2 flex flex-col items-center px-1 py-0.5">
            <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.03em]" style={{ color: over ? OVER : EFFORT }}>
              Esfuerzo
            </span>
          </button>
          <button onClick={() => ask('objetivo')} className="-mx-1 flex flex-col items-center px-1 py-0.5">
            <span className="whitespace-nowrap text-[11px] text-neutral-400">
              obj. {target.low}–{target.high}
            </span>
          </button>
          {!resting && strain.real === null && plannedValue !== null && (
            <button onClick={() => ask('previsto')} className="-mx-1 mt-1 flex items-baseline gap-1 px-1 py-0.5">
              <span className="text-[11px] text-neutral-400">previsto</span>
              <span className="num text-sm font-semibold" style={{ color: PLAN }}>
                ~{plannedValue}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* La leyenda del tramo suave: cuánto has bajado desde que saliste. Sin nada gastado no hay tramo ni línea. */}
      {started !== null && now !== null && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-neutral-400" data-testid="energy-legend">
          <span className="h-[7px] w-4 shrink-0 rounded-full bg-white/[0.28]" aria-hidden="true" />
          <span>
            {isToday ? 'Has bajado' : 'Bajaste'} <span className="num font-semibold text-neutral-200">{started - now} %</span> · saliste con <span className="num font-semibold text-neutral-200">{started} %</span>
          </span>
        </p>
      )}

      {/* Hoy, Rex dice el consejo y el cierre del día. Un día pasado conserva el balance y la frase. */}
      {!isToday &&
        (balance ? (
          <BalanceBox balance={balance} target={target} isToday={isToday} notDone={notDone} />
        ) : (
          <p className="mx-auto mt-5 max-w-[23rem] text-center text-[13px] leading-relaxed text-neutral-400">
            {strain.real === null && energy.items.some((i) => i.kind === 'descanso') ? 'Ese día descansaste.' : sentence(strain, isToday)}
            {strain.real !== null && notDone ? <> {notDone}</> : null}
          </p>
        ))}
    </section>
  );
}
