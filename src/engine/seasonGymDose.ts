/**
 * Cuántos GHD sit-ups y muscle-ups entran en la pieza corta de la temporada: se sube un escalón cada vez que haces lo pedido y se baja si
 * hiciste menos. Si la quitas o cambias el movimiento, se queda como estaba. Se calcula del historial.
 */

import { seasonWeekday } from './seasonPicks';
import { TEMPORADA_START, temporadaDay } from './temporada2027';
import { GYM_DOSES } from '../data/library/temporada2027Wods';
import type { SessionHistoryEntry } from '../data/athlete/types';

/** Con más días que estos sin hacer GHD, se vuelve dos escalones atrás: las agujetas fuertes salen al volver de golpe. */
const GHD_REST_DAYS = 21;

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** Qué lleva ese día en la pieza corta: GHD los lunes y muscle-ups los martes, salvo en tests, descargas y puesta a punto. */
export function seasonGymFor(dateIso: string): 'ghd-situp' | 'bar-muscle-up' | undefined {
  const day = temporadaDay(dateIso);
  if (!day || day.rest || day.isTest || day.week.soft || day.week.n === 24) return undefined;
  return (['ghd-situp', 'bar-muscle-up'] as const)[seasonWeekday(dateIso)];
}

/** El total de repeticiones de ese movimiento que toca el día `dateIso`: un escalón más cada vez que hiciste lo pedido y uno menos si hiciste menos. */
export function seasonGymDose(history: SessionHistoryEntry[], id: string, dateIso: string): number {
  const steps = GYM_DOSES[id];
  const past = history.filter((e) => e.date >= TEMPORADA_START && e.date < dateIso && e.gymDone?.[id] !== undefined).sort((a, b) => a.date.localeCompare(b.date));
  const rested = (step: number, last: string | null, now: string) => (id === 'ghd-situp' && last && daysBetween(last, now) > GHD_REST_DAYS ? Math.max(0, step - 2) : step);
  let step = 0;
  let last: string | null = null;
  for (const entry of past) {
    const due = rested(step, last, entry.date);
    step = Math.min(steps.length - 1, Math.max(0, due + (entry.gymDone![id] >= steps[due] ? 1 : -1)));
    last = entry.date;
  }
  return steps[rested(step, last, dateIso)];
}

/** Lo que marca en la sesión la pieza corta de GHD o muscle-up. */
export const GYM_FORMAT = 'Después del WOD';

/** La pieza corta de ese movimiento: el GHD en 4 series; los muscle-ups, de uno en uno. */
export function gymPiece(id: string, total: number): { format: string; sets: number; reps: string; notes: string } {
  return id === 'ghd-situp'
    ? { format: GYM_FORMAT, sets: 4, reps: String(Math.round(total / 4)), notes: 'Si dudas, haz menos series y márcalo: el daño muscular no se nota hasta uno o dos días después.' }
    : { format: GYM_FORMAT, sets: total, reps: '1', notes: 'Sueltos y limpios, con descanso entre uno y otro. Si no salen, cámbialos por dominadas.' };
}
