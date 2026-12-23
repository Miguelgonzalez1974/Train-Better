import type { AthleteProfile, LiftFact, ProgressionRecord, SessionHistoryEntry, WorkSetEntry } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { estimate1rm } from './levelCategories';
import { resolveOlyPRKey, resolveStrengthPRKey } from './prResolution';
import { liftLogOf } from './workoutMoves';

/**
 * El resumen por día de cada levantamiento, para el informe de fuerza del Escáner: cuántas series, cómo salieron, lo más pesado, el 1RM
 * estimado, el RPE y el test si lo hubo. El registro de series solo guarda las últimas 300, así que estos resúmenes se archivan aparte
 * (`profile.liftArchive`) para que el informe pueda mirar meses atrás. Puro.
 */

/** Cuántos resúmenes se archivan: un año de entrenos con holgura. */
export const LIFT_ARCHIVE_LIMIT = 900;
/** Las series que guarda el registro (`profile.workLog`). */
export const WORK_LOG_LIMIT = 300;

export const liftFactKey = (f: { date: string; movementId: string }) => `${f.date}|${f.movementId}`;

export interface LiftSources {
  workLog: WorkSetEntry[];
  progressionLog: ProgressionRecord[];
  history: SessionHistoryEntry[];
}

const half = (kg: number) => Math.round(kg * 2) / 2;

function factsOfDates(dates: Set<string>, workLog: WorkSetEntry[], progressionLog: ProgressionRecord[]): LiftFact[] {
  const groups = new Map<string, WorkSetEntry[]>();
  for (const s of workLog) {
    if (!dates.has(s.date)) continue;
    const key = liftFactKey(s);
    const list = groups.get(key);
    if (list) list.push(s);
    else groups.set(key, [s]);
  }
  return [...groups.values()].map((sets): LiftFact => {
    const { date, movementId, block } = sets[0];
    const done = sets.filter((s) => s.quality !== 'fallada' && s.kg > 0);
    const top = done.reduce<WorkSetEntry | null>((best, s) => (!best || s.kg > best.kg || (s.kg === best.kg && s.reps > best.reps) ? s : best), null);
    const estimates = done.filter((s) => !s.asPlanned).map((s) => estimate1rm(s.kg, s.reps)).filter((e): e is number => e !== null);
    const planned = sets.filter((s) => s.asPlanned).length;
    const justas = sets.filter((s) => !s.asPlanned && s.quality === 'justa').length;
    const falladas = sets.filter((s) => !s.asPlanned && s.quality === 'fallada').length;
    const rpe = progressionLog.find((r) => r.date === date && r.movementId === movementId)?.rpe;
    return {
      date,
      movementId,
      block,
      sets: sets.length,
      ...(planned > 0 ? { planned } : {}),
      ...(justas > 0 ? { justas } : {}),
      ...(falladas > 0 ? { falladas } : {}),
      ...(top ? { topKg: top.kg } : {}),
      ...(top && top.reps > 0 ? { topReps: top.reps } : {}),
      ...(estimates.length > 0 ? { est: half(Math.max(...estimates)) } : {}),
      ...(rpe !== undefined ? { rpe } : {}),
    };
  });
}

/** Los tests de máximos del historial, puestos en el resumen de su día (o creando uno sin series). */
function withTests(facts: LiftFact[], history: SessionHistoryEntry[]): LiftFact[] {
  const byKey = new Map(facts.map((f) => [liftFactKey(f), f]));
  for (const e of history) {
    if (e.testLoadKg == null || e.testLoadKg <= 0) continue;
    const movement = e.movementIds.map((id) => getMovementById(id)).find((m) => m && (resolveStrengthPRKey(m) ?? resolveOlyPRKey(m)));
    if (!movement) continue;
    const key = liftFactKey({ date: e.date, movementId: movement.id });
    const fact = byKey.get(key) ?? { date: e.date, movementId: movement.id, block: movement.pattern === 'olyLift' ? 'oly' : 'strength', sets: 0 };
    byKey.set(key, { ...fact, test: e.testLoadKg });
  }
  return [...byKey.values()];
}

/**
 * El archivo al día: los días de `touched` se rehacen con las series que hay ahora (sin series, desaparecen), los días con series que
 * aún no estaban archivados entran, y el resto se conserva.
 */
export function updatedLiftArchive(archive: LiftFact[] | undefined, sources: LiftSources, touched: string[] = []): LiftFact[] {
  const archived = new Set((archive ?? []).map((f) => f.date));
  const redo = new Set([...touched, ...sources.workLog.map((s) => s.date).filter((d) => !archived.has(d))]);
  const kept = (archive ?? []).filter((f) => !redo.has(f.date));
  return withTests([...kept, ...factsOfDates(redo, sources.workLog, sources.progressionLog)], sources.history)
    .sort((a, b) => a.date.localeCompare(b.date) || a.movementId.localeCompare(b.movementId))
    .slice(-LIFT_ARCHIVE_LIMIT);
}

/** Todos los resúmenes conocidos: los días que siguen en el registro de series mandan; de los que ya salieron, los archivados. */
export function allLiftFacts(profile: AthleteProfile, history: SessionHistoryEntry[]): LiftFact[] {
  // Con los levantamientos anotados en entrenos añadidos, además de los del registro de series.
  const workLog = liftLogOf(profile);
  const stored = profile.workLog ?? [];
  // Con el registro lleno, su día más antiguo puede estar a medias: ahí vale lo archivado.
  const partial = stored.length >= WORK_LOG_LIMIT ? stored.reduce((d, s) => (s.date < d ? s.date : d), stored[0].date) : null;
  const fresh = [...new Set(workLog.map((s) => s.date))].sort().filter((d) => d !== partial);
  return updatedLiftArchive(profile.liftArchive, { workLog, progressionLog: profile.progressionLog ?? [], history }, fresh);
}
