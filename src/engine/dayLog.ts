import type { DailySession, DayPart, DayRecord, DayRow, SessionBlockResult, SessionHistoryEntry, WorkSetEntry } from '../data/athlete/types';
import { complexLogId } from '../data/complexes';
import { benchmarkWorkouts, resolveMovementDisplayName } from '../data/movements';
import { describeSkipped } from './sessionParts';
import { isMeaningfulWodResult } from './wodScoring';

/**
 * El resumen de cada día por apartados (fuerza, oly, WOD, skill, accesorio), para verlo desde el calendario. El historial solo guarda las últimas 30
 * sesiones y la sesión prevista 21 días: esto se archiva al anotar cada sesión y aguanta un año largo. Puro.
 */

export const DAY_LOG_LIMIT = 400;
const PARTS: DayPart[] = ['fuerza', 'oly', 'wod', 'skill', 'accesorio', 'nota'];

const num = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

/** «3×10 · 30 kg» si todas fueron iguales; si no, serie a serie: «5×60 · 3×90 · 1×107,5 kg». */
export function setsText(sets: Pick<WorkSetEntry, 'kg' | 'reps' | 'quality'>[]): string {
  if (sets.length === 0) return '';
  const [first] = sets;
  const failed = (s: Pick<WorkSetEntry, 'quality'>) => (s.quality === 'fallada' ? ' (fallada)' : '');
  if (sets.every((s) => s.kg === first.kg && s.reps === first.reps && s.quality !== 'fallada')) {
    const scheme = first.reps > 0 ? `${sets.length}×${first.reps}` : `${sets.length} series`;
    return first.kg > 0 ? `${scheme} · ${num(first.kg)} kg` : scheme;
  }
  const items = sets.map((s) => `${s.kg > 0 && s.reps > 0 ? `${s.reps}×${num(s.kg)}` : num(s.kg > 0 ? s.kg : s.reps)}${failed(s)}`);
  return `${items.join(' · ')}${sets.some((s) => s.kg > 0) ? ' kg' : ''}`;
}

const logIdOf = (b: SessionBlockResult) => (b.complex ? complexLogId(b.complex.id) : b.movementId);
const nameOfBlock = (b: SessionBlockResult) => b.complex?.name ?? resolveMovementDisplayName(b.movementId);

function scheme(sets: number | undefined, reps: string | undefined, kg: number | undefined): string {
  const work = sets ? `${sets}×${reps ?? ''}`.replace(/×$/, ' series') : (reps ?? '');
  return [work, kg ? `${num(kg)} kg` : null].filter(Boolean).join(' · ');
}

function liftRows(entry: SessionHistoryEntry, blocks: SessionBlockResult[], workLog: WorkSetEntry[]): DayRow[] {
  const skipped = new Set((entry.skipped ?? []).map((p) => p.block));
  const day = workLog.filter((s) => s.date === entry.date && Boolean(s.movementId));
  const out: DayRow[] = [];
  for (const block of ['strength', 'oly'] as const) {
    const part: DayPart = block === 'strength' ? 'fuerza' : 'oly';
    const planned = blocks.filter((b) => b.block === block);
    const order = (id: string) => {
      const i = planned.findIndex((b) => logIdOf(b) === id);
      return i < 0 ? planned.length : i;
    };
    const logged = [...new Set(day.filter((s) => s.block === block).map((s) => s.movementId))].sort((a, b) => order(a) - order(b));
    for (const id of logged) {
      const sets = day.filter((s) => s.block === block && s.movementId === id).sort((a, b) => a.setNumber - b.setNumber);
      const plan = planned.find((b) => logIdOf(b) === id);
      out.push({ part, name: plan ? nameOfBlock(plan) : resolveMovementDisplayName(id), text: setsText(sets) });
    }
    // Sin ninguna serie anotada, queda el levantamiento principal tal como estaba previsto.
    if (logged.length === 0 && !skipped.has(block)) {
      const mains = planned.filter((b) => !b.subgroup);
      const main = block === 'oly' ? (mains.find((b) => b.complex) ?? mains[mains.length - 1]) : mains[0];
      if (main) out.push({ part, name: nameOfBlock(main), text: scheme(main.sets, main.reps, main.loadKg), planned: true });
    }
  }
  return out;
}

function wodName(blocks: SessionBlockResult[]): string {
  const bench = blocks.find((b) => b.movementId.startsWith('benchmark:'));
  if (bench) {
    const found = benchmarkWorkouts.find((w) => `benchmark:${w.id}` === bench.movementId);
    if (found && found.category !== 'custom') return found.name;
  }
  const title = blocks.find((b) => b.title)?.title?.replace(/^"|"$/g, '');
  return title ?? 'WOD';
}

function wodMoves(blocks: SessionBlockResult[]): string {
  const moves = blocks.flatMap((b) => {
    if (b.movementId.startsWith('benchmark:')) {
      const bench = benchmarkWorkouts.find((w) => `benchmark:${w.id}` === b.movementId);
      return bench ? bench.movements.map((id) => resolveMovementDisplayName(b.benchmarkSwaps?.[id] ?? id)) : [];
    }
    return [[b.reps, resolveMovementDisplayName(b.movementId), b.loadKg ? `${num(b.loadKg)} kg` : null].filter(Boolean).join(' ')];
  });
  return moves.join(', ');
}

/** Cómo se hace: «21-15-9», «3 rounds for time»… (sin la coletilla de dónde sale). */
function wodScheme(blocks: SessionBlockResult[]): string {
  const bench = blocks.find((b) => b.movementId.startsWith('benchmark:'));
  const format = blocks[0]?.format ?? (bench ? benchmarkWorkouts.find((w) => `benchmark:${w.id}` === bench.movementId)?.format : undefined);
  return (format ?? '').replace(/\s*—\s*WOD real.*$/i, '').replace(/^for time:?\s*/i, '').replace(/\s*reps for time$/i, '').trim();
}

function wodRows(entry: SessionHistoryEntry, session: DailySession | null, blocks: SessionBlockResult[]): DayRow[] {
  const results = [entry.wodResult, entry.wodResult2];
  const how = (value: string) => `${value} · ${entry.rxOrScaled === 'rx' ? 'Rx' : 'Escalado'}`;
  if (entry.freeWod) return isMeaningfulWodResult(results[0]) ? [{ part: 'wod', name: 'WOD', text: results[0].value }] : [];
  if (session?.source === 'custom') return [];
  const wod = entry.wodBlocks?.length ? entry.wodBlocks : blocks.filter((b) => b.block === 'wod');
  const skips = (entry.skipped ?? []).filter((p) => p.block === 'wod');
  const parts: (1 | 2)[] = wod.some((b) => b.wodPart === 2) || entry.wodResult2 ? [1, 2] : [1];
  return parts.flatMap((part): DayRow[] => {
    if (skips.some((p) => p.part === undefined || p.part === part || parts.length === 1)) return [];
    const own = parts.length > 1 ? wod.filter((b) => (b.wodPart ?? 1) === part) : wod;
    const stored = results[part - 1];
    const result = isMeaningfulWodResult(stored) ? how(stored.value) : undefined;
    if (own.length === 0 && !result) return [];
    const moves = [wodScheme(own), wodMoves(own)].filter(Boolean).join(': ');
    return [{ part: 'wod', name: wodName(own), ...(result ? { text: result } : {}), ...(moves ? { sub: moves } : {}) }];
  });
}

/** El día de una sesión anotada. `session` es la prevista, si sigue guardada. */
export function buildDayRecord(entry: SessionHistoryEntry, session: DailySession | null, workLog: WorkSetEntry[]): DayRecord {
  const blocks = session && session.source !== 'custom' ? session.blocks : [];
  const skipped = new Set((entry.skipped ?? []).map((p) => p.block));
  const rows: DayRow[] = [...liftRows(entry, blocks, workLog), ...wodRows(entry, session, blocks)];
  if (!skipped.has('skill')) {
    for (const b of blocks.filter((x) => x.block === 'skill')) rows.push({ part: 'skill', name: nameOfBlock(b), ...(b.sets || b.reps ? { text: scheme(b.sets, b.reps, b.loadKg) } : {}) });
  }
  if (!skipped.has('accessory')) {
    for (const b of blocks.filter((x) => x.block === 'accessory')) {
      const done = b.loggedSets !== undefined || b.loggedKg !== undefined;
      const sets = b.loggedSets ?? b.sets;
      const kg = b.loggedKg ?? b.loadKg;
      const text = done ? [sets ? `${sets} series` : '', kg ? `${num(kg)} kg` : null].filter(Boolean).join(' · ') : scheme(sets, b.reps, kg);
      rows.push({ part: 'accesorio', name: resolveMovementDisplayName(b.movementId), ...(text ? { text } : {}) });
    }
  }
  const note = session?.source === 'custom' ? session.customNote?.trim() : undefined;
  if (note) rows.push({ part: 'nota', name: note });
  const left = describeSkipped(entry.skipped);
  if (left) rows.push({ part: 'nota', name: left });
  return { date: entry.date, ...(entry.durationMin ? { minutes: entry.durationMin } : {}), ...(entry.rpe ? { rpe: entry.rpe } : {}), rows };
}

/**
 * Lo archivado y lo que se puede rehacer hoy del mismo día. Manda lo nuevo, salvo que ya no quede de dónde sacarlo (la sesión caducó, las series se
 * cayeron del registro): entonces se conserva lo que se guardó cuando sí estaba.
 */
export function mergeDayRecord(old: DayRecord | undefined, next: DayRecord, hasSession: boolean): DayRecord {
  if (!old) return next;
  const rows = PARTS.flatMap((part) => {
    const now = next.rows.filter((r) => r.part === part);
    const before = old.rows.filter((r) => r.part === part);
    if (part === 'fuerza' || part === 'oly') {
      if (now.some((r) => !r.planned)) return now;
      if (before.some((r) => !r.planned)) return before;
    }
    return now.length > 0 || hasSession ? now : before;
  });
  return { ...next, rows };
}

/** El archivo con las sesiones que siguen en el historial puestas al día. */
export function updatedDayLog(old: DayRecord[] | undefined, history: SessionHistoryEntry[], sessions: Record<string, DailySession> | undefined, workLog: WorkSetEntry[]): DayRecord[] {
  const byDate = new Map((old ?? []).map((d) => [d.date, d]));
  const entries = new Map(history.map((e) => [e.date, e]));
  for (const [date, entry] of entries) {
    // Un registro raro no puede impedir guardar la sesión: ese día se queda como estaba.
    try {
      const session = sessions?.[date] ?? null;
      byDate.set(date, mergeDayRecord(byDate.get(date), buildDayRecord(entry, session, workLog), Boolean(session)));
    } catch (error) {
      console.error('No se pudo archivar el día', date, error);
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-DAY_LOG_LIMIT);
}
