import type { AthleteProfile, DayWorkout, MoveSet, WorkSetEntry, WorkoutMove } from '../data/athlete/types';
import { allMovements, resolveMovementDisplayName } from '../data/movements';
import { liftBlockOf, liftChoices } from './addedLifts';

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

/** Los nombres del catálogo van en inglés: se entiende también lo que se suele decir. */
const ALIASES: [RegExp, string][] = [
  [/elevacion(es)? lateral(es)?/g, 'lateral raise'],
  [/curl (de )?martillo/g, 'hammer curl'],
  [/curl (de )?b[ie]ceps?( con barra)?|curl (con )?barra|barbell biceps? curl/g, 'bicep curl'],
  [/press (de )?hombros?|shoulder press|press militar/g, 'strict press'],
  [/press (de )?banca/g, 'bench press'],
  [/peso muerto/g, 'deadlift'],
  [/sentadilla frontal/g, 'front squat'],
  [/sentadilla/g, 'squat'],
  [/zancadas?/g, 'lunge'],
  [/dominadas?/g, 'pull up'],
  [/flexion(es)?/g, 'push up'],
  [/fondos/g, 'dip'],
  [/plancha/g, 'plank'],
  [/arrancada/g, 'snatch'],
  [/cargada/g, 'clean'],
];
const inCatalogWords = (text: string) => ALIASES.reduce((q, [from, to]) => q.replace(from, to), text);

/** Los movimientos del catálogo que casan con lo escrito (todas las palabras, sin acentos ni mayúsculas); primero los que empiezan por ello. */
export function searchMovements(query: string, limit = 6): MoveHit[] {
  const words = inCatalogWords(plain(query)).split(' ').filter(Boolean);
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

export const MAX_MOVE_SETS = 10;

const oneKg = (kg: number | undefined) => (kg !== undefined && Number.isFinite(kg) && kg > 0 ? Math.round(kg * 10) / 10 : undefined);
const oneSet = (r: MoveSet): MoveSet => {
  const kg = oneKg(r.kg);
  return { reps: positive(r.reps, 999), ...(kg !== undefined ? { kg } : {}) };
};

/** Las series de un movimiento: las anotadas una a una o, si solo se guardó el resumen, `sets` iguales. */
export function rowsOf(m: WorkoutMove): MoveSet[] {
  if (m.rows?.length) return m.rows;
  return Array.from({ length: Math.min(MAX_MOVE_SETS, positive(m.sets, 99)) }, () => ({ reps: m.reps, ...(m.kg !== undefined ? { kg: m.kg } : {}) }));
}

/** El movimiento con estas series y su resumen (cuántas, las repeticiones de la última y el mayor peso). */
export function withRows(m: WorkoutMove, rows: MoveSet[]): WorkoutMove {
  const top = Math.max(0, ...rows.map((r) => r.kg ?? 0));
  const { kg: _kg, ...rest } = m;
  return { ...rest, sets: rows.length, reps: rows[rows.length - 1]?.reps ?? m.reps, ...(top > 0 ? { kg: top } : {}), rows };
}

/** Cambia las repeticiones o los kilos de una serie; las siguientes que llevaban lo mismo cambian con ella. */
export function editRow(rows: MoveSet[], index: number, patch: { reps?: number; kg?: number | null }): MoveSet[] {
  const before = rows[index];
  if (!before) return rows;
  return rows.map((r, i) => {
    if (i < index) return r;
    const next: MoveSet = { ...r };
    if (patch.reps !== undefined && (i === index || r.reps === before.reps)) next.reps = patch.reps;
    if (patch.kg !== undefined && (i === index || r.kg === before.kg)) {
      if (patch.kg === null) delete next.kg;
      else next.kg = patch.kg;
    }
    return next;
  });
}

/** Un movimiento listo para guardar: series y reps como enteros de 1 a 99 y 1 a 999, kilos solo si son más de 0. */
export function cleanMove(m: WorkoutMove): WorkoutMove | null {
  const name = m.name.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!name) return null;
  const base: WorkoutMove = { ...(m.movementId ? { movementId: m.movementId } : {}), name, sets: positive(m.sets, 99), reps: positive(m.reps, 999) };
  if (m.rows?.length) return withRows(base, m.rows.slice(0, MAX_MOVE_SETS).map(oneSet));
  const kg = oneKg(m.kg);
  return { ...base, ...(kg !== undefined ? { kg } : {}) };
}

const kgText = (kg: number) => String(kg).replace('.', ',');
const allSame = <T,>(list: T[]) => list.every((x) => x === list[0]);

/** «Puente de glúteo 3×12 · 20 kg»; con series distintas, «Strict Press 4×8 · 20-20-20-30 kg». */
export function describeMove(m: WorkoutMove): string {
  const rows = rowsOf(m);
  const reps = rows.map((r) => r.reps);
  const size = allSame(reps) ? `${m.rows?.length ?? m.sets}×${reps[0]}` : `${reps.join('-')} reps`;
  const kgs = rows.map((r) => r.kg ?? 0);
  const load = kgs.every((kg) => kg === 0) ? '' : ` · ${allSame(kgs) ? kgText(kgs[0]) : kgs.map(kgText).join('-')} kg`;
  return `${m.name} ${size}${load}`;
}

/** Los movimientos en una línea, para la fila del día. */
export function describeMoves(moves: WorkoutMove[] | undefined): string {
  return (moves ?? []).map(describeMove).join(' · ');
}

const sameMove = (a: { movementId?: string; name: string }, b: { movementId?: string; name: string }) =>
  a.movementId || b.movementId ? a.movementId === b.movementId : plain(a.name) === plain(b.name);

/** Lo que hiciste la última vez de este movimiento: en un entreno añadido o en las series de una sesión. */
export function lastMoveRows(
  profile: { workouts?: DayWorkout[]; workLog?: WorkSetEntry[] },
  move: { movementId?: string; name: string },
  todayIso: string,
  excludeWorkoutId?: string,
): { date: string; rows: MoveSet[] } | null {
  let best: { date: string; rows: MoveSet[] } | null = null;
  for (const w of profile.workouts ?? []) {
    if (w.date > todayIso || w.id === excludeWorkoutId) continue;
    const found = (w.moves ?? []).find((m) => sameMove(m, move));
    if (found && (!best || w.date >= best.date)) best = { date: w.date, rows: rowsOf(found) };
  }
  if (move.movementId) {
    const sets = (profile.workLog ?? []).filter((s) => s.movementId === move.movementId && s.date <= todayIso && s.quality !== 'fallada');
    const date = sets.reduce((d, s) => (s.date > d ? s.date : d), '');
    if (date && (!best || date > best.date)) {
      const rows = sets.filter((s) => s.date === date).sort((a, b) => a.setNumber - b.setNumber).map((s) => oneSet({ reps: s.reps, kg: s.kg }));
      best = { date, rows: rows.slice(0, MAX_MOVE_SETS) };
    }
  }
  return best;
}

/**
 * El registro de series con los levantamientos (fuerza y halterofilia) anotados en entrenos añadidos: para ver el historial de cada
 * levantamiento. No lo usa el motor para decidir cargas. Si ese día ya hay series de ese movimiento en el registro, mandan las del registro.
 */
export function liftLogOf(profile: Pick<AthleteProfile, 'workLog' | 'workouts'>): WorkSetEntry[] {
  const log = profile.workLog ?? [];
  const lifts = new Map(liftChoices().map((m) => [m.id, m]));
  const logged = new Set(log.map((s) => `${s.date}|${s.movementId}`));
  const extra: WorkSetEntry[] = [];
  const count = new Map<string, number>();
  for (const w of profile.workouts ?? []) {
    for (const m of w.moves ?? []) {
      const movement = m.movementId ? lifts.get(m.movementId) : undefined;
      if (!movement || logged.has(`${w.date}|${movement.id}`)) continue;
      for (const r of rowsOf(m)) {
        if (!r.kg) continue;
        const key = `${w.date}|${movement.id}`;
        count.set(key, (count.get(key) ?? 0) + 1);
        extra.push({ date: w.date, movementId: movement.id, block: liftBlockOf(movement), setNumber: count.get(key)!, kg: r.kg, reps: r.reps });
      }
    }
  }
  return extra.length > 0 ? [...log, ...extra].sort((a, b) => a.date.localeCompare(b.date)) : log;
}
