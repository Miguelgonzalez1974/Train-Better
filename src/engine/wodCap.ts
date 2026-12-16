import type { DailySession, SessionBlockResult } from '../data/athlete/types';
import { benchmarkWorkouts } from '../data/movements';
import { getCatalogWod } from './wodCatalog';
import { originalWodTextOf } from './wodExplain';
import { wodIntervalsOf } from './wodIntervals';
import { getWodProfile } from './wodProfile';
import { getWodScoreType } from './wodScoring';
import { setsByCalories } from './wodStructure';

/**
 * El límite de tiempo de un WOD, para el reloj de entreno. Hay dos clases:
 * - `cap`: el time cap de un WOD por tiempo. Al llegar a él sin haber terminado, el WOD queda como "no terminado".
 * - `amrap`: la duración de un AMRAP. Llegar a ella no es un fallo, es el final normal del WOD.
 * Solo salen los límites que el propio WOD declara (el cap de un benchmark o de una programación real, o los minutos de un
 * AMRAP); un WOD por tiempo sin cap conocido no lleva ninguno y el atleta lo puede poner a mano en el reloj.
 */
export interface WodCap {
  seconds: number;
  kind: 'cap' | 'amrap';
  /** Tope sugerido por la app (el WOD no declara ninguno): el reloj avisa al llegar, pero sigue contando y no da el WOD por no terminado. */
  soft?: boolean;
}

/** Formatos que se terminan por trabajo hecho (no por tiempo): su límite es un cap. */
const CAPPED_FORMATS = new Set(['forTime', 'chipper', 'ladder']);

/** Los bloques de WOD de una parte: en un día normal todos; en un doble WOD, los de esa parte. */
function partEntries(session: DailySession, part: 1 | 2): SessionBlockResult[] {
  const all = session.blocks.filter((b) => b.block === 'wod');
  return all.some((b) => b.wodPart !== undefined) ? all.filter((b) => (b.wodPart ?? 1) === part) : part === 1 ? all : [];
}

/** Minutos de un AMRAP escritos en el formato ("AMRAP 12 min", "AMRAP 10:00"), o null. */
function amrapMinutes(format: string | undefined): number | null {
  const m = format?.match(/^AMRAP\s*(\d+)\s*(?:min|:00)?/i);
  if (m) return Number(m[1]);
  // La recuperación activa («RPE 2 · 45 min total») es un «tantas vueltas en 45 minutos»: el reloj para a los 45.
  const total = format?.match(/(\d+)\s*min total/i);
  return total ? Number(total[1]) : null;
}

/** El id de la ficha del catálogo de un WOD, si la tiene. */
function catalogIdOf(entries: SessionBlockResult[]): string | undefined {
  const benchmarkId = entries.find((b) => b.movementId.startsWith('benchmark:'))?.movementId.replace('benchmark:', '');
  const libraryId = entries.find((b) => b.wodLibraryId)?.wodLibraryId;
  return entries.find((b) => b.wodCatalogId)?.wodCatalogId ?? (benchmarkId ? `bm:${benchmarkId}` : undefined) ?? (libraryId ? `lib:${libraryId}` : undefined);
}

export function wodCapFor(session: DailySession, part: 1 | 2 = 1): WodCap | null {
  const entries = partEntries(session, part);
  if (entries.length === 0) return null;

  const benchmarkEntry = entries.find((b) => b.movementId.startsWith('benchmark:'));
  const benchmark = benchmarkEntry ? benchmarkWorkouts.find((w) => w.id === benchmarkEntry.movementId.replace('benchmark:', '')) : undefined;
  // El límite de un WOD por tiempo es un cap (se puede quedar sin terminar); el de uno que se puntúa por rondas o repeticiones (un
  // AMRAP, p. ej. Cindy con sus 20 min) es solo el final del WOD.
  if (benchmark?.timeCapMinutes) return { seconds: benchmark.timeCapMinutes * 60, kind: benchmark.scoreType === 'time' ? 'cap' : 'amrap' };

  // El tope escrito en el texto original de un WOD real.
  const written = /(?:(\d+) min time cap|time cap:? (\d+) min)/i.exec(originalWodTextOf(entries[0]?.notes) ?? '');
  if (written) return { seconds: Number(written[1] ?? written[2]) * 60, kind: 'cap' };

  const catalogId = catalogIdOf(entries);
  const cat = catalogId ? getCatalogWod(catalogId) : undefined;
  if (cat?.durationMin) {
    if (cat.durationBasis === 'cap') return { seconds: cat.durationMin * 60, kind: CAPPED_FORMATS.has(cat.format) ? 'cap' : 'amrap' };
    if (cat.format === 'amrap' && (cat.durationBasis === 'format' || cat.durationBasis === 'header')) return { seconds: cat.durationMin * 60, kind: 'amrap' };
  }

  // WOD que genera el coach: solo un AMRAP declara su duración en el formato.
  const minutes = amrapMinutes(entries[0]?.format);
  return minutes ? { seconds: minutes * 60, kind: 'amrap' } : null;
}

/** Margen del tope sugerido sobre el tiempo previsto, y lo mínimo que se le deja. */
const SOFT_CAP_FACTOR = 1.25;
const SOFT_CAP_MIN_MARGIN = 120;

/**
 * El tope que se enseña de un WOD: el suyo si lo declara; si es por tiempo y no tiene, uno sugerido (el tiempo previsto, o el que suele
 * tardarse según el catálogo, con margen y redondeado al minuto). Null en AMRAP, intervalos y WODs sin tiempo previsto.
 */
export function wodTimeCapFor(session: DailySession, part: 1 | 2 = 1): WodCap | null {
  const official = wodCapFor(session, part);
  if (official) return official.kind === 'cap' ? official : null;
  const entries = partEntries(session, part);
  const first = entries[0];
  if (!first || getWodScoreType(session, part) !== 'time' || wodIntervalsOf(first.format, first.notes)) return null;
  // Con descansos entre series, un tope sugerido para el conjunto no dice nada.
  if (setsByCalories(first.format ?? '')) return null;
  const target = entries.find((b) => b.wodTarget?.unit === 'seconds' && b.wodTarget.high > 0)?.wodTarget;
  const catalogId = catalogIdOf(entries);
  const expected = catalogId ? getWodProfile(catalogId)?.expectedMin : null;
  const base = target ? target.high : expected ? expected * 60 : null;
  if (!base) return null;
  return { seconds: Math.ceil(Math.max(base * SOFT_CAP_FACTOR, base + SOFT_CAP_MIN_MARGIN) / 60) * 60, kind: 'cap', soft: true };
}
