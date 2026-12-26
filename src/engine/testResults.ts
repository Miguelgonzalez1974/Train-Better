/**
 * Lo que sale de un día de test de 1RM y qué pasa con las marcas. En la temporada manda lo levantado, suba o baje: los kilos de lo que
 * viene salen de tu forma de hoy y no de un récord viejo. En los demás tests una marca solo sube, y solo con evidencia (Rx y RPE alto).
 */

import { getMovementById } from '../data/movements';
import type { DailySession, PersonalRecords, PrLogEntry, SessionBlockResult } from '../data/athlete/types';
import type { LiftEdit } from './liftSets';
import { resolveOlyPRKey, resolveStrengthPRKey } from './prResolution';
import { PR_KEY_LABEL } from './responseProfile';

export interface TestResult {
  movementId: string;
  block: 'strength' | 'oly';
  kg: number;
}

/** Los levantamientos a máximo de la sesión, con su posición en `session.blocks`. */
export function testBlocksOf(session: Pick<DailySession, 'blocks'>): { entry: SessionBlockResult; index: number }[] {
  return session.blocks
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => (entry.block === 'strength' || entry.block === 'oly') && entry.format === 'Test 1RM');
}

/** El máximo de la tarjeta: la serie hecha más pesada que no se falló. `null` si no se hizo ninguna. */
export function testKgOf(edit: LiftEdit): number | null {
  const made = edit.rows.filter((r, i) => i < edit.done && r.quality !== 'fallada' && r.kg > 0);
  return made.length > 0 ? Math.max(...made.map((r) => r.kg)) : null;
}

export interface MarkChange {
  key: keyof PersonalRecords;
  from: number;
  to: number;
}

export interface TestOutcome {
  prs: PersonalRecords;
  changes: MarkChange[];
  /** Tan lejos de la marca que parece un error al escribir: no se guarda. */
  doubtful: MarkChange[];
  /** Fuera de la temporada: superan la marca pero sin Rx y RPE alto. */
  noEvidence: MarkChange[];
}

/** Más allá de esto, respecto a la marca, se toma por un error al teclear. */
const PLAUSIBLE = { min: 0.6, max: 1.4 };

export function applyTestResults(
  prs: PersonalRecords,
  results: TestResult[],
  opts: { season: boolean; evidence: boolean; date: string; prLog?: PrLogEntry[] },
): TestOutcome {
  const out: TestOutcome = { prs: { ...prs }, changes: [], doubtful: [], noEvidence: [] };
  for (const r of results) {
    const movement = getMovementById(r.movementId);
    const key = movement ? (r.block === 'oly' ? resolveOlyPRKey : resolveStrengthPRKey)(movement) : undefined;
    if (!key || !(r.kg > 0)) continue;
    const from = out.prs[key] ?? 0;
    if (r.kg === from) continue;
    // Apuntar tarde un test antiguo no pisa una marca puesta después.
    if (opts.prLog?.some((e) => e.key === key && e.date > opts.date)) continue;
    const change = { key, from, to: r.kg };
    if (opts.season) {
      if (from > 0 && (r.kg < from * PLAUSIBLE.min || r.kg > from * PLAUSIBLE.max)) {
        out.doubtful.push(change);
        continue;
      }
    } else if (r.kg < from) continue;
    else if (!opts.evidence) {
      out.noEvidence.push(change);
      continue;
    }
    out.prs[key] = r.kg;
    out.changes.push(change);
  }
  return out;
}

/** Los resultados que valen para el historial: con peso y, en la temporada, sin los que parecen un error al teclear. */
export function loggableTests(prs: PersonalRecords, results: TestResult[], season: boolean): TestResult[] {
  if (!season) return results.filter((r) => r.kg > 0);
  return results.filter((r) => r.kg > 0 && applyTestResults(prs, [r], { season, evidence: true, date: '' }).doubtful.length === 0);
}

const kg = (n: number): string => String(n).replace('.', ',');
const label = (key: string): string => PR_KEY_LABEL[key] ?? key;

/** Lo que se dice al cerrar un test de la temporada; `null` si no hay nada que decir. */
export function seasonTestMessage(outcome: TestOutcome): string | null {
  const parts: string[] = [];
  if (outcome.changes.length > 0) parts.push(`Marcas actualizadas: ${outcome.changes.map((c) => `${label(c.key)} ${kg(c.from)} → ${kg(c.to)} kg`).join(', ')}.`);
  for (const c of outcome.doubtful) parts.push(`No he guardado ${label(c.key)} ${kg(c.to)} kg: se aleja mucho de tu marca (${kg(c.from)}). Si es correcto, cámbialo en Mis marcas.`);
  const jerk = outcome.changes.find((c) => c.key === 'cleanAndJerk' && c.to < c.from);
  if (jerk && outcome.prs.clean > jerk.to) parts.push(`Tu clean sigue en ${kg(outcome.prs.clean)} kg (no se testea): bájalo en Mis marcas si también ha bajado.`);
  return parts.length > 0 ? parts.join(' ') : null;
}
