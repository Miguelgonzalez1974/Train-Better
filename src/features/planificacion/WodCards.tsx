import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Ghost, Pause } from 'lucide-react';
import type { ClockMove, ClockPlan, GhostMark, PlanState } from '../../engine/wodClockPlan';

/**
 * La tira del reloj: una tarjeta por movimiento, agrupadas por serie, ronda o bloque, y los descansos como una tarjeta más. La activa lleva borde
 * blanco y es la que responde al toque; las hechas quedan en verde con lo que tardaron (y la diferencia con tu vez anterior). Solo pinta.
 */

interface WodCardsProps {
  plan: ClockPlan;
  state: PlanState;
  /** Segundos del cronómetro. */
  elapsed: number;
  /** Tus segundos por movimiento la vez anterior, en orden; null si no hay con qué comparar. */
  previous: number[] | null;
  /** Por dónde va el fantasma, y cuántos segundos os separan (+ = vas por delante). */
  ghost?: GhostMark | null;
  gap?: number | null;
  /** Pantalla completa: letra y tarjetas grandes. */
  big?: boolean;
  /** Pantalla completa apaisada: tarjetas más bajas. */
  wide?: boolean;
  onTapActive?: () => void;
}

const mmss = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

const amountText = (m: ClockMove) => [m.amount, m.loadKg ? `${m.loadKg} kg` : null].filter(Boolean).join(' · ');

/** Lo que llevas de lo que hay: en calorías o repeticiones cuando todo se mide igual; si no, en movimientos. Los tramos en bucle no tienen total. */
function progressOf(plan: ClockPlan, state: PlanState): { done: number; total: number; unit: string } | null {
  if (plan.phases.some((p) => p.loop || p.seconds !== undefined && p.kind === 'work')) return null;
  const moves = plan.phases.flatMap((p, phase) => p.moves.map((m, move) => ({ m, phase, move })));
  if (moves.length === 0) return null;
  const unit = moves.every((x) => /^\d+ cal$/.test(x.m.amount)) ? 'cal' : moves.every((x) => /^\d+$/.test(x.m.amount)) ? 'reps' : 'movimientos';
  const weight = (x: (typeof moves)[number]) => (unit === 'movimientos' ? 1 : parseInt(x.m.amount, 10));
  const isDone = new Set(state.splits.map((s) => `${s.phase}:${s.move}`));
  return { unit, total: moves.reduce((s, x) => s + weight(x), 0), done: moves.filter((x) => isDone.has(`${x.phase}:${x.move}`)).reduce((s, x) => s + weight(x), 0) };
}

export function WodCards({ plan, state, elapsed, previous, ghost, gap, big, wide, onTapActive }: WodCardsProps) {
  const line = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLDivElement>(null);
  const after = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLElement | null>(null);
  // La raya del fantasma sobre su tarjeta; si queda fuera de lo que se ve (o te saca una ronda), un aviso en ese borde.
  const place = () => {
    const box = strip.current;
    const mark = line.current;
    const sides = [before.current, after.current];
    for (const el of [mark, ...sides]) if (el) el.style.display = 'none';
    if (!box || !ghost) return;
    const show = (el: HTMLDivElement | null) => {
      if (el) el.style.display = 'flex';
    };
    if (ghost.laps !== 0) return show(sides[ghost.laps > 0 ? 1 : 0]);
    const card = box.querySelector<HTMLElement>(`[data-card="${ghost.card}"]`);
    if (!card || !mark) return;
    const x = card.offsetLeft + ghost.frac * card.offsetWidth;
    if (x < box.scrollLeft) show(sides[0]);
    else if (x > box.scrollLeft + box.clientWidth) show(sides[1]);
    else {
      mark.style.left = `${x}px`;
      show(mark);
    }
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  useLayoutEffect(() => placeRef.current());
  useEffect(() => {
    const box = strip.current;
    if (!box) return;
    const show = () => {
      if (active.current && box.clientWidth > 0) box.scrollLeft = Math.max(0, active.current.offsetLeft - 48);
      placeRef.current();
    };
    show();
    // Al girar el móvil aparece la tira apaisada, que estaba oculta: hay que colocarla entonces.
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(show);
    seen?.observe(box);
    return () => seen?.disconnect();
  }, [state.phase, state.move, state.lap]);

  const progress = progressOf(plan, state);
  const height = big && !wide ? 'min-h-[8rem]' : wide ? 'min-h-[4.75rem]' : 'min-h-[6rem]';
  const width = big && !wide ? 'w-36' : wide ? 'w-32' : 'w-28';
  const nameSize = big && !wide ? 'text-xl' : wide ? 'text-base' : 'text-[15px]';
  const setActive = (el: HTMLElement | null) => {
    if (el) active.current = el;
  };
  active.current = null;

  // El índice de cada movimiento entre todos, para casarlo con la vez anterior (solo sin tramos en bucle).
  let flat = 0;
  /** La tira, en orden: cajas de un grupo (serie, ronda, bloque) y, entre ellas, los descansos. */
  const boxes: ({ group: number; cards: ReactNode[] } | { rest: ReactNode })[] = [];
  const addCards = (group: number, cards: ReactNode[]) => {
    const last = boxes[boxes.length - 1];
    if (last && 'group' in last && last.group === group) last.cards.push(...cards);
    else boxes.push({ group, cards });
  };

  plan.phases.forEach((p, i) => {
    if (p.kind === 'rest') {
      const on = i === state.phase;
      const left = on ? state.phaseStart + p.seconds! - elapsed : p.seconds!;
      boxes.push({
        rest: (
        <div
          key={`r${i}`}
          ref={on ? setActive : undefined}
          className={`flex w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 text-sky-400 ${on ? 'border-sky-400 bg-sky-400/15' : 'border-sky-400/30'} ${i < state.phase ? 'opacity-40' : ''}`}
        >
          <Pause size={14} strokeWidth={2.5} aria-hidden="true" />
          <span className="text-[10px] font-semibold uppercase">descanso</span>
          <span className="text-base font-bold tabular-nums">{mmss(Math.ceil(left))}</span>
        </div>
        ),
      });
      return;
    }
    const current = i === state.phase;
    const past = i < state.phase;
    const cards = p.moves.map((m, j) => {
      const on = current && j === state.move;
      const done = past || (current && j < state.move);
      const own = state.splits.filter((s) => s.phase === i && s.move === j);
      const split = own.length > 0 ? own[own.length - 1].seconds : null;
      const at = p.loop ? null : flat++;
      const card = at ?? j;
      const delta = done && split !== null && at !== null && previous ? Math.round(previous[at] - split) : null;
      const time = on ? mmss(elapsed - state.moveStart) : split !== null ? mmss(split) : '—';
      const body = (
        <>
          <span className={`w-full font-bold leading-tight [overflow-wrap:anywhere] ${nameSize} ${on ? 'text-white' : done ? 'text-brand-neon' : 'text-neutral-500'}`}>{m.name}</span>
          <span className={`w-full text-sm leading-tight ${on ? 'font-semibold text-brand-orange' : done ? 'text-brand-neon' : 'text-neutral-500'}`}>{amountText(m)}</span>
          <span className={`mt-auto flex w-full items-baseline justify-between gap-1 text-sm tabular-nums ${on ? 'text-white' : done ? 'font-semibold text-brand-neon' : 'text-neutral-600'}`}>
            {time}
            {delta !== null && delta !== 0 && <span className={`text-[11px] ${delta > 0 ? 'text-brand-neon' : 'text-brand-orange'}`}>{delta > 0 ? `−${delta}s` : `+${-delta}s`}</span>}
          </span>
        </>
      );
      const cls = `flex shrink-0 flex-col items-start gap-0.5 rounded-lg border-2 px-2 py-1.5 text-left ${height} ${width} ${on ? 'border-white bg-white/10' : done ? 'border-transparent bg-brand-neon/10' : 'border-transparent'}`;
      return on && onTapActive ? (
        <button key={`${i}-${j}`} data-card={card} ref={setActive} onClick={onTapActive} aria-label={`${m.name} hecho`} className={`${cls} active:bg-white/20`}>
          {body}
        </button>
      ) : (
        <div key={`${i}-${j}`} data-card={card} ref={on ? setActive : undefined} className={cls}>
          {body}
        </div>
      );
    });
    addCards(p.group, cards);
  });

  const loopLap = plan.phases.length === 1 && plan.phases[0].loop;
  const apart = ghost && ghost.laps !== 0 ? `${Math.abs(ghost.laps)} ${Math.abs(ghost.laps) === 1 ? 'ronda' : 'rondas'}` : gap ? `${Math.abs(Math.round(gap))} s` : '';
  const edge = (side: 'left' | 'right', ref: typeof before) => (
    <div ref={ref} data-testid={`ghost-${side}`} className={`pointer-events-none absolute top-0 z-10 hidden items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-black ${side === 'left' ? 'left-0' : 'right-0'}`}>
      {side === 'left' && '‹'}
      <Ghost size={13} strokeWidth={2.5} aria-hidden="true" />
      {apart}
      {side === 'right' && '›'}
    </div>
  );
  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-label="Tramos del WOD">
      {progress && !wide && (
        <div className="flex items-center gap-2 text-xs tabular-nums text-neutral-300">
          <span>
            {progress.done} / {progress.total} {progress.unit}
          </span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <span className="block h-full rounded-full bg-brand-neon" style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} />
          </span>
          <span>{Math.round((progress.done / progress.total) * 100)}%</span>
        </div>
      )}
      <div className="relative min-w-0">
      {ghost && edge('left', before)}
      {ghost && edge('right', after)}
      <div ref={strip} onScroll={() => placeRef.current()} className={`relative flex min-w-0 gap-1.5 overflow-x-auto pb-1 ${ghost ? 'pt-5' : ''}`} data-testid="wod-cards">
        {ghost && (
          <div ref={line} data-testid="ghost-line" aria-hidden="true" className="pointer-events-none absolute bottom-1 top-0 z-10 hidden w-0 flex-col items-center">
            <Ghost size={18} strokeWidth={2.5} className="shrink-0 text-white" />
            <span className="w-0.5 flex-1 rounded-full bg-white" />
          </div>
        )}
        {boxes.map((box) => {
          if ('rest' in box) return box.rest;
          const label = loopLap ? `Ronda ${state.lap + 1}` : `${plan.word} ${box.group + 1}`;
          return (
            <div key={`g${box.group}`} className="flex shrink-0 overflow-hidden rounded-xl border-2 border-white/15">
              {(plan.groups > 1 || loopLap) && (
                <span className="flex items-center justify-center bg-white/10 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-300 [writing-mode:vertical-rl] [transform:rotate(180deg)]">
                  {label}
                </span>
              )}
              {box.cards}
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
