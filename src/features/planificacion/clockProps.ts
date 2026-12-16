import type { DailySession, SessionHistoryEntry, WodSplitsRecord } from '../../data/athlete/types';
import { feltLight } from '../../engine/dayLight';
import { wodCapFor, wodTimeCapFor, type WodCap } from '../../engine/wodCap';
import { pickGhost, wodKeyOf, wodTrackInfo } from '../../engine/wodGhost';
import { paceTip } from '../../engine/wodPace';
import { getWodParts, getWodScoreType } from '../../engine/wodScoring';
import type { CardsConfig, TrackConfig } from './TrainingTimer';
import { clockPlanFor, planHasRest, planSeconds, previousMoveTimes } from '../../engine/wodClockPlan';
import { allSplits } from '../../engine/wodPacingReport';

/** Un día suave no empuja a correr contra el fantasma: descarga, intensidad baja o semáforo ámbar o rojo. */
export function isSoftDay(session: DailySession): boolean {
  const light = session.dayLight;
  const tired = Boolean(light && (light.color !== 'verde' || feltLight(light) !== 'verde'));
  return Boolean(session.deloadReason) || tired || session.dayIntensity === 'baja';
}

/**
 * Lo que necesita el reloj de entreno de un día: el límite de tiempo de cada parte del WOD y el modo fantasma (tramos y fantasma). Sirve igual
 * para la sesión de hoy y para la vista previa de otro día, que usa el reloj para ver cómo queda.
 */
/** La tira de tarjetas de cada parte, con tus tiempos de la vez anterior; y el tope del reloj de cada una, que con tira sale de sus tramos. */
export function clockCardsFor(
  session: DailySession,
  history: SessionHistoryEntry[],
  ghosts: WodSplitsRecord[],
  written: Record<1 | 2, WodCap | null>,
): { caps: Record<1 | 2, WodCap | null>; cards: Partial<Record<1 | 2, CardsConfig | null>> } {
  const cards: Partial<Record<1 | 2, CardsConfig | null>> = {};
  const capFor = (part: 1 | 2): WodCap | null => {
    const plan = clockPlanFor(session, part);
    const key = plan ? wodKeyOf(session, part) : null;
    cards[part] = plan && key ? { plan, previous: previousMoveTimes(plan, key, allSplits(history, ghosts), session.date) } : null;
    // Un WOD por tramos de reloj dura lo que sumen sus tramos (no solo el primer bloque); con descansos y sin tiempos, no hay tope que valga.
    const total = plan ? planSeconds(plan) : null;
    if (total !== null) return { seconds: total, kind: 'amrap' };
    if (plan && planHasRest(plan)) return null;
    // El reloj lleva además el tope sugerido de los WOD por tiempo sin tope propio (solo avisa; no da el WOD por no terminado).
    return written[part] ?? wodTimeCapFor(session, part);
  };
  return { caps: { 1: capFor(1), 2: capFor(2) }, cards };
}

export function clockPropsFor(
  session: DailySession,
  history: SessionHistoryEntry[],
  ghosts: WodSplitsRecord[],
): { caps: Record<1 | 2, WodCap | null>; track: Partial<Record<1 | 2, TrackConfig | null>>; cards: Partial<Record<1 | 2, CardsConfig | null>> } {
  const caps: Record<1 | 2, WodCap | null> = { 1: wodCapFor(session, 1), 2: wodCapFor(session, 2) };
  const track: Partial<Record<1 | 2, TrackConfig | null>> = {};
  for (const part of getWodParts(session)) {
    const info = wodTrackInfo(session, part, getWodScoreType(session, part), caps[part]);
    track[part] = info
      ? {
          info,
          ghostFor: (mode) => pickGhost({ info, mode, todayIso: session.date, history, ghosts }),
          ghostDefaultOff: isSoftDay(session),
          paceFor: () => paceTip({ info, todayIso: session.date, history, ghosts }),
        }
      : null;
  }
  const clock = clockCardsFor(session, history, ghosts, caps);
  return { caps: clock.caps, track, cards: clock.cards };
}
