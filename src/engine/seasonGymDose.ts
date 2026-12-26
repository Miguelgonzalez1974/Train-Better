/**
 * Cuántos GHD sit-ups y muscle-ups entran en los WOD de la temporada: se sube un escalón cada vez que los haces como están escritos, se baja
 * si hiciste menos y se queda igual si los cambiaste por otro movimiento. Se calcula del historial.
 */

import { GYM_DOSES } from '../data/library/temporada2027Wods';
import { getLibraryWod } from '../data/library/libraryWods';
import type { SessionHistoryEntry } from '../data/athlete/types';
import { TEMPORADA_START } from './temporada2027';

/** Con más días que estos sin hacer GHD, se vuelve dos escalones atrás: las agujetas fuertes salen al volver de golpe. */
const GHD_REST_DAYS = 21;

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** Qué pasó con ese movimiento en un WOD de la temporada que lo llevaba: subir, mantener o bajar. */
function outcomeOf(entry: SessionHistoryEntry, id: string): 1 | 0 | -1 {
  const ghd = id === 'ghd-situp';
  const scaled = entry.wodScaling?.find((s) => s.movementId === id);
  if (scaled) return scaled.substituteId === id || ghd ? -1 : 0;
  // Cambiado desde la tarjeta: no está entre lo que hiciste.
  if (entry.wodMovementIds && !entry.wodMovementIds.includes(id)) return ghd ? -1 : 0;
  // Sin terminar, o escalado sin decir qué: no se sube.
  if (entry.wodResult?.capped || (entry.rxOrScaled === 'scaled' && (entry.wodScaling?.length ?? 0) === 0)) return 0;
  return 1;
}

/** El total de repeticiones de ese movimiento que toca el día `dateIso`. */
export function seasonGymDose(history: SessionHistoryEntry[], id: string, dateIso: string): number {
  const steps = GYM_DOSES[id];
  const past = history
    .filter((e) => e.date >= TEMPORADA_START && e.date < dateIso && !e.freeWod && getLibraryWod(e.wodLibraryId ?? '')?.lines.some(([m]) => m === id))
    .sort((a, b) => a.date.localeCompare(b.date));
  const rested = (step: number, last: string | null, now: string) => (id === 'ghd-situp' && last && daysBetween(last, now) > GHD_REST_DAYS ? Math.max(0, step - 2) : step);
  let step = 0;
  let last: string | null = null;
  for (const entry of past) {
    const outcome = outcomeOf(entry, id);
    step = Math.min(steps.length - 1, Math.max(0, rested(step, last, entry.date) + outcome));
    last = entry.date;
  }
  return steps[rested(step, last, dateIso)];
}
