import type { WorkoutMove } from '../data/athlete/types';
import { allMovements, resolveMovementDisplayName } from '../data/movements';

/**
 * Los movimientos de un entreno añadido a mano («Añadir entreno»): buscar uno del catálogo por su nombre, limpiar lo que se escribe y decirlo en una
 * línea. Puro.
 */

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export interface MoveHit {
  id: string;
  name: string;
}

/** Los movimientos del catálogo que casan con lo escrito (todas las palabras, sin acentos ni mayúsculas); primero los que empiezan por ello. */
export function searchMovements(query: string, limit = 6): MoveHit[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const seen = new Set<string>();
  const hits: (MoveHit & { rank: number })[] = [];
  for (const m of allMovements) {
    if (seen.has(m.id)) continue;
    const name = plain(m.name);
    if (!words.every((w) => name.includes(w))) continue;
    seen.add(m.id);
    hits.push({ id: m.id, name: resolveMovementDisplayName(m.id), rank: name.startsWith(words[0]) ? 0 : 1 });
  }
  return hits.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length).slice(0, limit).map(({ id, name }) => ({ id, name }));
}

const positive = (n: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(1, Math.round(n))) : 1);

/** Un movimiento listo para guardar: series y reps como enteros de 1 a 99 y 1 a 999, kilos solo si son más de 0. */
export function cleanMove(m: WorkoutMove): WorkoutMove | null {
  const name = m.name.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!name) return null;
  const kg = m.kg !== undefined && Number.isFinite(m.kg) && m.kg > 0 ? Math.round(m.kg * 10) / 10 : undefined;
  return { ...(m.movementId ? { movementId: m.movementId } : {}), name, sets: positive(m.sets, 99), reps: positive(m.reps, 999), ...(kg !== undefined ? { kg } : {}) };
}

/** «Puente de glúteo 3×12 · 20 kg». */
export function describeMove(m: WorkoutMove): string {
  return `${m.name} ${m.sets}×${m.reps}${m.kg ? ` · ${String(m.kg).replace('.', ',')} kg` : ''}`;
}

/** Los movimientos en una línea, para la fila del día. */
export function describeMoves(moves: WorkoutMove[] | undefined): string {
  return (moves ?? []).map(describeMove).join(' · ');
}
