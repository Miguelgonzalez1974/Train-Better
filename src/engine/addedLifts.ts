import type { DailySession, PersonalRecords, SessionBlockResult, VariantPersonalRecords, WorkSetEntry } from '../data/athlete/types';
import { getMovementById, getMovementsByBlock } from '../data/movements';
import type { Movement } from '../data/movements/types';
import type { LiftEdit } from './liftSets';
import { resolveLiftPrTarget } from './movementProgress';

/**
 * Los ejercicios que el atleta añade al anotar una sesión que no venía prevista (la propia o «otra cosa»): qué puede elegir, con qué series
 * sale rellenado cada uno (las de la última vez) y cómo queda guardado lo que hizo. Se anotan con las mismas tarjetas que la sesión del plan
 * y sus series van al registro como cualquier otra. Puro.
 */

const MAX_SETS = 10;
const MAX_REPS = 30;
const NEW_SETS = 3;
const NEW_REPS = 3;
/** Sin registro anterior se propone esta parte de la marca; sin marca, la barra sola. */
const START_PCT = 0.6;
const BAR_KG = 20;

type LiftBlock = 'strength' | 'oly';

const roundStep = (v: number) => Math.round(v / 2.5) * 2.5;
const kgText = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
const isLift = (m: Movement | undefined): m is Movement => Boolean(m && m.blocks.some((b) => b === 'strength' || b === 'oly'));

export function liftChoices(): Movement[] {
  const all = [...getMovementsByBlock('strength'), ...getMovementsByBlock('oly')];
  return [...new Map(all.map((m) => [m.id, m])).values()];
}

export const liftBlockOf = (movement: Movement): LiftBlock => (movement.blocks.find((b) => b === 'strength' || b === 'oly') as LiftBlock | undefined) ?? 'strength';

/** Los levantamientos de siempre, para rellenar los huecos cuando aún hay poco registro. */
const USUAL = ['back-squat', 'deadlift', 'clean-and-jerk', 'snatch', 'bench-press', 'push-press', 'front-squat'];

/** Los que más haces (por días distintos con series anotadas) y, detrás, los de siempre. */
export function frequentLifts(workLog: WorkSetEntry[], limit = 7): Movement[] {
  const days = new Map<string, Set<string>>();
  for (const s of workLog) {
    if (!days.has(s.movementId)) days.set(s.movementId, new Set());
    days.get(s.movementId)!.add(s.date);
  }
  const mine = [...days.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).map(([id]) => id);
  return [...new Set([...mine, ...USUAL])].map((id) => getMovementById(id)).filter(isLift).slice(0, limit);
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Los nombres del catálogo van en inglés: se entiende también lo que se dice en español. */
const SPANISH: [RegExp, string][] = [
  [/peso muerto/g, 'deadlift'],
  [/press (de )?banca/g, 'bench press'],
  [/press militar/g, 'strict press'],
  [/sentadilla frontal/g, 'front squat'],
  [/sentadilla/g, 'squat'],
  [/arrancada/g, 'snatch'],
  [/cargada/g, 'clean'],
  [/envion/g, 'jerk'],
];

export function searchLifts(query: string, limit = 8): Movement[] {
  const text = SPANISH.reduce((q, [from, to]) => q.replace(from, to), plain(query)).trim();
  if (!text) return [];
  const words = text.split(/\s+/);
  // Primero los que empiezan por lo escrito («deadlift» antes que «sumo deadlift»).
  const rank = (m: Movement) => (plain(m.name).startsWith(text) ? 0 : 1);
  return liftChoices()
    .filter((m) => words.every((w) => plain(m.name).includes(w)))
    .sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length)
    .slice(0, limit);
}

export interface LastLift {
  date: string;
  rows: { reps: number; kg: number }[];
  topKg: number;
}

/** Las series del último día (antes de `beforeIso`) en que se hizo el movimiento con peso. */
export function lastLift(workLog: WorkSetEntry[], movementId: string, beforeIso: string): LastLift | null {
  const sets = workLog.filter((s) => s.movementId === movementId && s.date < beforeIso && s.kg > 0 && s.reps > 0 && s.quality !== 'fallada');
  if (sets.length === 0) return null;
  const date = sets.reduce((m, s) => (s.date > m ? s.date : m), sets[0].date);
  const rows = sets
    .filter((s) => s.date === date)
    .sort((a, b) => a.setNumber - b.setNumber)
    .slice(0, MAX_SETS)
    .map((s) => ({ reps: s.reps, kg: s.kg }));
  return { date, rows, topKg: Math.max(...rows.map((r) => r.kg)) };
}

/** El bloque de unas series: lo que queda guardado en la sesión. `reps` y `loadKg` son los de la serie más pesada. */
function blockOf(base: SessionBlockResult, rows: { reps: number; kg: number }[]): SessionBlockResult {
  const top = rows.reduce((best, r) => (r.kg >= best.kg ? r : best), rows[0]);
  const { logAsSingle: _single, waveSize: _wave, ...rest } = base;
  return { ...rest, sets: rows.length, reps: String(top.reps), loadKg: top.kg, setPlan: rows.map((r) => ({ reps: r.reps, kg: r.kg })), ...(rows.length === 1 ? { logAsSingle: true } : {}) };
}

export function newAddedLift(movement: Movement, ctx: { workLog: WorkSetEntry[]; prs?: PersonalRecords; variantPrs?: VariantPersonalRecords; dateIso: string }): SessionBlockResult {
  const base: SessionBlockResult = { block: liftBlockOf(movement), movementId: movement.id };
  const last = lastLift(ctx.workLog, movement.id, ctx.dateIso);
  if (last) return blockOf(base, last.rows);
  const target = ctx.prs ? resolveLiftPrTarget(movement, ctx.variantPrs) : null;
  const mark = target ? ((target.kind === 'variant' ? ctx.variantPrs?.[target.key as keyof VariantPersonalRecords] : ctx.prs?.[target.key as keyof PersonalRecords]) ?? 0) : 0;
  const kg = mark > 0 ? Math.max(BAR_KG, roundStep(mark * START_PCT)) : BAR_KG;
  return blockOf(base, Array.from({ length: NEW_SETS }, () => ({ reps: NEW_REPS, kg })));
}

/** Una serie más, igual que la última, y ya dada por hecha. */
export function addSet(edit: LiftEdit): LiftEdit {
  const last = edit.rows[edit.rows.length - 1];
  if (!last || edit.rows.length >= MAX_SETS) return edit;
  const { quality: _quality, ...copy } = last;
  const rows = [...edit.rows, { ...copy, n: last.n + 1, manual: false }];
  return { ...edit, rows, done: rows.length };
}

export function dropSet(edit: LiftEdit): LiftEdit {
  if (edit.rows.length <= 1) return edit;
  const rows = edit.rows.slice(0, -1);
  return { ...edit, rows, done: Math.min(edit.done, rows.length) };
}

/** Cambia las repeticiones de una serie; las siguientes que llevaban las mismas cambian con ella. */
export function changeReps(edit: LiftEdit, index: number, delta: number): LiftEdit {
  const before = edit.rows[index]?.reps;
  if (before === undefined) return edit;
  const next = Math.max(1, Math.min(MAX_REPS, before + delta));
  return { ...edit, rows: edit.rows.map((r, i) => (i === index || (i > index && r.reps === before) ? { ...r, reps: next } : r)) };
}

/** Lo que se hizo de un ejercicio añadido, listo para guardar; null si no se hizo ninguna serie. */
export function settledLift(block: SessionBlockResult, edit: LiftEdit): SessionBlockResult | null {
  const rows = edit.rows.slice(0, edit.done).map((r) => ({ reps: r.reps, kg: r.kg }));
  return rows.length > 0 ? blockOf(block, rows) : null;
}

/** «3×3 · 105 kg», o «3 series · hasta 110 kg» si no fueron todas iguales. */
export function liftSummary(block: SessionBlockResult): string {
  const rows = block.setPlan?.length ? block.setPlan : [{ reps: Number(block.reps) || 0, kg: block.loadKg ?? 0 }];
  const same = rows.every((r) => r.kg === rows[0].kg && r.reps === rows[0].reps);
  if (same) return `${rows.length}×${rows[0].reps} · ${kgText(rows[0].kg)} kg`;
  return `${rows.length} series · hasta ${kgText(Math.max(...rows.map((r) => r.kg)))} kg`;
}

/** La nota sin las frases de «sin detalle de bloques» que pone «otra cosa»: con ejercicios anotados ya no son ciertas. */
export function noteForLifts(note: string | undefined): string {
  return (note ?? '').replace(/Registrado (solo con (RPE|esfuerzo y minutos), sin detalle de bloques\.|sin detalle de bloques\. )/g, '').trim();
}

/** La sesión escrita por el atleta con los ejercicios que se anotaron en las tarjetas. */
export function withAddedLifts(session: DailySession, lifts: SessionBlockResult[]): DailySession {
  return { ...session, blocks: lifts, ...(lifts.length > 0 ? { customNote: noteForLifts(session.customNote) } : {}) };
}
