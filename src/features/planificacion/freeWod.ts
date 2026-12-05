import type { SessionHistoryEntry, WodResult } from '../../data/athlete/types';
import { buildWodResult, EMPTY_WOD_FORM, formFromWodResult, isMeaningfulWodResult, type WodResultForm } from '../../engine/wodScoring';
import type { ClockStop } from './workoutClockResult';

/**
 * El resultado de un WOD que el atleta escribe a su manera («otra cosa» o una sesión propia): por tiempo o por rondas, sin movimientos. Se guarda
 * como resultado del día, marcado como `freeWod`: se ve en el resumen, pero no cuenta para Tu nivel ni se compara con otros WODs. Puro.
 */

export type FreeWodMode = 'time' | 'rounds' | 'none';

export interface FreeWod {
  mode: FreeWodMode;
  form: WodResultForm;
  /** Viene del cronómetro y aún no se ha tocado. */
  fromClock?: boolean;
}

export const NO_FREE_WOD: FreeWod = { mode: 'none', form: EMPTY_WOD_FORM };

/** Una parada más corta que esto no es un WOD (un arranque sin querer). */
const MIN_CLOCK_SECONDS = 30;

export function freeWodResult(wod: FreeWod): WodResult | undefined {
  if (wod.mode === 'none') return undefined;
  const result = buildWodResult(wod.mode === 'time' ? 'time' : 'rounds+reps', { ...wod.form, capped: false });
  return isMeaningfulWodResult(result) ? result : undefined;
}

/** Lo ya guardado, para volver a enseñarlo al corregir. */
export function freeWodFrom(result: WodResult | undefined): FreeWod {
  if (!result || result.capped || (result.scoreType !== 'time' && result.scoreType !== 'rounds+reps')) return NO_FREE_WOD;
  return { mode: result.scoreType === 'time' ? 'time' : 'rounds', form: formFromWodResult(result) };
}

/** La última parada del cronómetro de hoy: sale como tiempo, y las rondas contadas quedan puestas por si se cambia a rondas. */
export function freeWodFromClock(runs: ClockStop[]): FreeWod {
  const stop = [...runs].reverse().find((r) => r.seconds >= MIN_CLOCK_SECONDS);
  if (!stop) return NO_FREE_WOD;
  const total = Math.round(stop.seconds);
  return { mode: 'time', form: { ...EMPTY_WOD_FORM, minutes: Math.floor(total / 60), seconds: total % 60, rounds: stop.rounds }, fromClock: true };
}

/** «Por tiempo · 8:40», «Rondas · 7 rondas + 12 reps». */
export function freeWodText(result: WodResult): { label: string; value: string } {
  if (result.scoreType !== 'rounds+reps') return { label: 'Por tiempo', value: result.value };
  const [rounds, reps = 0] = result.value.split('+').map(Number);
  const parts = [rounds > 0 ? `${rounds} ${rounds === 1 ? 'ronda' : 'rondas'}` : '', reps > 0 ? `${reps} reps` : ''].filter(Boolean);
  return { label: 'Rondas', value: parts.join(' + ') || result.value };
}

/** La entrada del historial con el resultado libre puesto; sin resultado, tal cual. */
export function withFreeWod(entry: SessionHistoryEntry, wod: FreeWod): SessionHistoryEntry {
  const result = freeWodResult(wod);
  return result ? { ...entry, wodResult: result, freeWod: true } : entry;
}
