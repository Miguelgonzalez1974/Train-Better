/**
 * EL ESFUERZO QUE DICE EL PULSO: de lo que el cronómetro leyó de la pulsera en un entreno que no es el WOD («otra cosa»), una sugerencia de
 * RPE (1-10) para ofrecerla al anotarlo. Solo sugiere: el atleta la usa o no, y sin pulsera todo queda como antes. Las proporciones son de
 * partida, para ajustarlas con las semanas. Puro.
 */
import type { WodHeartRecord } from '../data/athlete/types';
import { MIN_COVERAGE, coverageOf, recordKey } from './wodHeart';

/** Menos de esto de reloj no da para hablar de esfuerzo. */
export const EFFORT_MIN_SECONDS = 300;
/** El RPE que vale de partida cada zona de pulso, de la 1 a la 5. */
const ZONE_RPE = [2, 4, 6, 8, 10] as const;
/** Si pasas esta parte del tiempo en las zonas 4 y 5, el entreno fue más duro de lo que dice la media (y más si pasa de la mitad). */
const HARD_SHARE = [0.25, 0.5] as const;

export interface HeartEffort {
  /** El RPE (1-10) que sugiere el pulso. */
  rpe: number;
  /** Segundos en las zonas 4 y 5. */
  hardSec: number;
  minutes: number;
}

/** El RPE que sugiere el pulso de un entreno; null con poca señal o muy poco tiempo. */
export function rpeFromHeart(r: WodHeartRecord): HeartEffort | null {
  if (r.deleted || r.durationSec < EFFORT_MIN_SECONDS || coverageOf(r) < MIN_COVERAGE) return null;
  const total = r.zones.reduce((sum, s) => sum + s, 0);
  if (total <= 0) return null;
  const mean = r.zones.reduce((sum, s, i) => sum + s * (ZONE_RPE[i] ?? 10), 0) / total;
  const hardSec = (r.zones[3] ?? 0) + (r.zones[4] ?? 0);
  const share = hardSec / total;
  const bonus = share >= HARD_SHARE[1] ? 2 : share >= HARD_SHARE[0] ? 1 : 0;
  return { rpe: Math.min(10, Math.max(1, Math.round(mean) + bonus)), hardSec, minutes: Math.round(r.durationSec / 60) };
}

/** El registro de pulso de lo que se acaba de cronometrar como otra cosa: el del mismo arranque, o el último del día con ese nombre. */
export function heartForClock(log: WodHeartRecord[] | undefined, stop: { date: string; name: string; heartStartedAt?: number } | null): WodHeartRecord | null {
  if (!stop) return null;
  const day = (log ?? []).filter((r) => r.date === stop.date && !r.deleted);
  if (stop.heartStartedAt !== undefined) {
    const key = recordKey({ date: stop.date, startedAt: stop.heartStartedAt });
    const same = day.find((r) => recordKey(r) === key);
    if (same) return same;
  }
  return day.filter((r) => r.label === stop.name || r.origin === stop.name).sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
}
