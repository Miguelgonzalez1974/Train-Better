/**
 * Tu nivel en los WOD de la temporada: si pasas de sobra el objetivo dos veces seguidas, los siguientes llevan más repeticiones; si no
 * llegas (o escalas), menos. El objetivo no cambia, así que el volumen se acerca solo a lo tuyo. Se calcula del historial: no guarda nada.
 */

import { getLibraryWod } from '../data/library/libraryWods';
import { GYM_DOSES } from '../data/library/temporada2027Wods';
import type { SessionHistoryEntry, WodResult } from '../data/athlete/types';
import { TEMPORADA_START, TEMPORADA_WEEKS } from './temporada2027';
import { parsePublishedGoal } from './wodTargets';

export const WOD_LEVEL_MIN = -3;
export const WOD_LEVEL_MAX = 3;
/** Cuánto cambia el volumen en cada escalón. */
export const WOD_LEVEL_STEP = 0.1;

export type WodOutcome = 'sobrado' | 'justo' | 'corto';

function againstGoal(result: WodResult, goalText: string | undefined): WodOutcome | null {
  // Guardar sin apuntar nada deja «0» o «0:00»: no dice cómo salió.
  if (/^0(:00)?$/.test(result.value)) return null;
  const goal = parsePublishedGoal(goalText, result.scoreType);
  if (!goal) return null;
  if (goal.unit === 'seconds') {
    const m = /^(\d+):(\d{2})$/.exec(result.value);
    if (!m) return null;
    const seconds = Number(m[1]) * 60 + Number(m[2]);
    return seconds < goal.low ? 'sobrado' : seconds > goal.high ? 'corto' : 'justo';
  }
  const rounds = /^(\d+)/.exec(result.value);
  if (goal.unit !== 'rounds' || !rounds) return null;
  return Number(rounds[1]) > goal.high ? 'sobrado' : Number(rounds[1]) < goal.low ? 'corto' : 'justo';
}

/** Cómo salió el WOD de la temporada de ese día; `null` si no dice nada (sin resultado, otro WOD, descarga o el del jueves). */
export function seasonWodOutcome(entry: SessionHistoryEntry): WodOutcome | null {
  const id = entry.wodLibraryId;
  const match = /^t27-(\d+)-(?!jue)/.exec(id ?? '');
  if (!match || entry.freeWod || TEMPORADA_WEEKS[Number(match[1]) - 1]?.soft) return null;
  // Escalar o no terminar dentro del tope: se te quedó grande. Escalar el GHD o el muscle-up solo cuenta para ellos (ver `seasonGymDose`).
  const scaling = entry.wodScaling ?? [];
  const unexplained = entry.rxOrScaled === 'scaled' && scaling.length === 0;
  if (entry.wodResult?.capped || unexplained || scaling.some((s) => !GYM_DOSES[s.movementId])) return 'corto';
  const scored = entry.wodResult ? againstGoal(entry.wodResult, getLibraryWod(id!)?.goal) : null;
  if (scored) return scored;
  return entry.wodFeel === 'facil' ? 'sobrado' : entry.wodFeel ? 'justo' : null;
}

/** El escalón (-3 a +3) con el que se sirve un WOD de la temporada ese día: cuenta lo registrado antes. */
export function seasonWodLevel(history: SessionHistoryEntry[], dateIso: string): number {
  const past = history.filter((e) => e.date >= TEMPORADA_START && e.date < dateIso).sort((a, b) => a.date.localeCompare(b.date));
  let level = 0;
  let streak = 0;
  for (const entry of past) {
    const outcome = seasonWodOutcome(entry);
    if (!outcome) continue;
    if (outcome === 'justo') {
      streak = 0;
      continue;
    }
    const step = outcome === 'sobrado' ? 1 : -1;
    streak = Math.sign(streak) === step ? streak + step : step;
    if (Math.abs(streak) === 2) {
      level = Math.min(WOD_LEVEL_MAX, Math.max(WOD_LEVEL_MIN, level + step));
      streak = 0;
    }
  }
  return level;
}
