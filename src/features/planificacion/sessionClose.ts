import { GYM_DOSES } from '../../data/library/temporada2027Wods';
import { seasonGymDose } from '../../engine/seasonGymDose';
import { seasonWodLevel } from '../../engine/seasonWodLevel';
import { resetUpcomingSessions } from '../../lib/sessionCacheReset';
import { toLocalIsoDate } from '../../engine/periodization';
import { seasonLiftFactor } from '../../engine/progression';
import type { DailySession, PersonalRecords, RxOrScaled, SessionBlockResult, SessionHistoryEntry, SetFeedbackEntry, VariantPersonalRecords, WodResult, WodSplitsRecord } from '../../data/athlete/types';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { getMovementById } from '../../data/movements';
import { estimateE1RMFromRpe } from '../../engine/e1rm';
import { resolveOlyPRKey, resolveStrengthPRKey, resolveVariantPRKey, toHistoryEntry } from '../../engine/generateSession';
import { levelResultsOfEntry, scaledResultsOfEntry } from '../../engine/levelCategories';
import { countsForProgression, evaluateLiftSession, mainLiftBlock, type ProgressionKind } from '../../engine/progression';
import { feelFromRpe, parseWorkingReps } from '../../engine/setFeedback';
import { applySkips, skippedParts, type Skips } from '../../engine/sessionParts';
import { classifyWod } from '../../engine/wodCategory';
import type { buildWodDetail } from '../../engine/wodMovements';
import { loggableTests, type TestResult } from '../../engine/testResults';

/**
 * Cerrar una sesión (la de hoy o la de un día pasado): lo que se escribe en el historial y en la progresión es EXACTAMENTE lo mismo, venga de donde
 * venga (el mazo de anotar de hoy o el de un día que se quedó sin apuntar). Así un día pasado alimenta a Tu nivel, a la progresión y al coach igual que hoy.
 */

export interface CloseInput {
  session: DailySession;
  prs: PersonalRecords;
  skips: Skips;
  rxOrScaled: RxOrScaled;
  rpe: number;
  durationMin: number;
  /** El resultado de cada parte del WOD (ya sin las partes no hechas). */
  wodResults: Partial<Record<1 | 2, WodResult | undefined>>;
  wodParts: (1 | 2)[];
  /** Lo levantado en cada máximo del día. */
  tests?: TestResult[];
  wodDetail?: ReturnType<typeof buildWodDetail>;
  wodSplits?: WodSplitsRecord[];
  /** La hora a la que se cierra («19:40»), solo al cerrar la sesión del mismo día. */
  closedAt?: string;
  /** Cómo salió el skill del día (se ignora si la parte de skill se marcó como no hecha). */
  skillOutcome?: 'limpio' | 'justo' | 'no';
}

/**
 * La entrada del historial de una sesión cerrada: solo lo que se hizo (las partes no hechas se quitan y quedan en `skipped`, y tampoco cuentan los
 * ejercicios desmarcados del calentamiento o la vuelta a la calma), con la categoría de cada WOD y lo que cuenta para Tu nivel.
 */
export function buildClosedEntry(i: CloseInput): SessionHistoryEntry {
  const { skips } = i;
  const session = i.session.blocks.some((b) => b.notDone) ? { ...i.session, blocks: i.session.blocks.filter((b) => !b.notDone) } : i.session;
  const notDone = skippedParts(skips);
  const wodCategories: NonNullable<SessionHistoryEntry['wodCategories']> = {};
  for (const part of i.wodParts) {
    if (skips[part === 1 ? 'wod1' : 'wod2']) continue;
    const verdict = classifyWod(session, part, { prs: i.prs });
    if (verdict.category) wodCategories[part] = verdict.category;
  }
  const tests = loggableTests(i.prs, i.tests ?? [], Boolean(session.planLabel))
    .filter((t) => !skips[t.block])
    .map(({ movementId, kg }) => ({ movementId, kg }));
  const built: SessionHistoryEntry = {
    ...toHistoryEntry(applySkips(session, skips), i.rxOrScaled, i.rpe, i.durationMin, i.wodResults[1], tests[0]?.kg, i.wodParts.includes(2) ? i.wodResults[2] : undefined, i.wodDetail),
    ...(tests.length > 0 ? { tests } : {}),
    ...(notDone.length > 0 ? { skipped: notDone } : {}),
    ...(i.closedAt ? { closedAt: i.closedAt } : {}),
    ...(i.skillOutcome && !skips.skill ? { skillOutcome: i.skillOutcome } : {}),
    ...(i.wodSplits && i.wodSplits.length > 0 ? { wodSplits: i.wodSplits } : {}),
    ...(Object.keys(wodCategories).length > 0 ? { wodCategories } : {}),
  };
  const levelResults = levelResultsOfEntry(built, i.prs);
  const levelScaled = scaledResultsOfEntry(built, i.prs);
  return { ...built, ...(levelResults.length > 0 ? { levelResults } : {}), ...(levelScaled.length > 0 ? { levelScaled } : {}) };
}

/** Si lo cerrado ese día cambia algo de lo que viene en la temporada (kilos o repeticiones): entonces lo ya calculado se rehace. */
function seasonChanged(date: string, keys: string[]): boolean {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + 1);
  const after = toLocalIsoDate(next);
  const profile = athleteRepository.getProfile();
  const history = athleteRepository.getHistory();
  if (seasonWodLevel(history, after) !== seasonWodLevel(history, date)) return true;
  if (Object.keys(GYM_DOSES).some((id) => seasonGymDose(history, id, after) !== seasonGymDose(history, id, date))) return true;
  const factor = (key: string, day: string) => seasonLiftFactor(profile.progressionLog, key, profile.prLog, day, profile.progressionSettings);
  return keys.some((key) => factor(key, after) !== factor(key, date));
}

/**
 * Anota cómo salió el levantamiento principal de fuerza y el de oly (limpia, hecha, dura, fallo) para la progresión por resultados. No anota nada de una
 * parte que se marcó como no hecha, si no se registraron todas sus series o si el formato no es de reps limpias (rampas, olas, complejos, series únicas).
 */
export function recordProgressionFor(session: DailySession, skips: Skips): void {
  if (!countsForProgression(session)) return;
  const log = athleteRepository.getWorkLog();
  const feedbackLog = athleteRepository.getSetFeedbackLog();
  const records = (['strength', 'oly'] as const).flatMap((kind: ProgressionKind) => {
    if (skips[kind]) return [];
    const block = mainLiftBlock(session.blocks, kind);
    const movement = block ? getMovementById(block.movementId) : undefined;
    if (!block || !movement) return [];
    const rootKey = (kind === 'oly' ? resolveOlyPRKey : resolveStrengthPRKey)(movement);
    const record = evaluateLiftSession({
      date: session.date,
      kind,
      block,
      key: rootKey ?? resolveVariantPRKey(movement),
      sets: log.filter((e) => e.date === session.date && e.movementId === block.movementId && e.block === kind),
      feedback: feedbackLog.find((e) => e.date === session.date && e.movementId === block.movementId),
      rpeProves: Boolean(session.planLabel),
    });
    return record ? [record] : [];
  });
  if (records.length > 0) athleteRepository.appendProgressionRecords(records);
  if (session.planLabel && seasonChanged(session.date, records.map((r) => r.key))) resetUpcomingSessions(toLocalIsoDate(new Date()));
}

/**
 * Clave de PR y % del 1RM del levantamiento valorado. La clave se resuelve igual que en el motor (`resolveStrengthPRKey/resolveOlyPRKey ?? resolveVariantPRKey`)
 * para que `computeResponseProfile` agregue la sensación bajo la misma clave con la que el motor prescribe ese lift.
 */
function setFeedbackTarget(block: SessionBlockResult, prescribedKg: number, prs: PersonalRecords, variantPrs: VariantPersonalRecords | undefined): { prKey?: string; pctOf1rm?: number } {
  const movement = getMovementById(block.movementId);
  if (!movement) return {};
  const rootKey = (block.block === 'oly' ? resolveOlyPRKey : resolveStrengthPRKey)(movement);
  const variantKey = resolveVariantPRKey(movement);
  const prKey = rootKey ?? variantKey ?? undefined;
  if (!prKey) return {};
  const pr = rootKey ? prs[rootKey] : variantPrs?.[variantKey!];
  const pctOf1rm = pr && pr > 0 ? Math.round((prescribedKg / pr) * 100) / 100 : undefined;
  return { prKey, pctOf1rm };
}

/**
 * El esfuerzo de la serie más pesada de un levantamiento, como lo guarda el coach para calibrar (y estimar el 1RM). Null si no se puede valorar (sin peso
 * prescrito, o con menos de 2 series sin ser una serie única). `existing` es la valoración que ya hubiera ese día para ese movimiento.
 */
export function liftRpeEntry(date: string, block: SessionBlockResult, topSet: { kg: number; reps: number }, rpe: number, existing: SetFeedbackEntry | undefined, prs: PersonalRecords, variantPrs: VariantPersonalRecords | undefined): SetFeedbackEntry | null {
  const prescribedKg = existing?.prescribedKg ?? block.loadKg ?? 0;
  const prescribedSets = existing?.prescribedSets ?? block.sets ?? (block.logAsSingle ? 1 : 0);
  const prescribedReps = existing?.prescribedReps ?? parseWorkingReps(block.reps ?? '') ?? 0;
  if (prescribedKg <= 0 || (prescribedSets < 2 && !block.logAsSingle)) return null;
  const { prKey, pctOf1rm } = setFeedbackTarget(block, prescribedKg, prs, variantPrs);
  const estimated1rm = estimateE1RMFromRpe(topSet.kg, topSet.reps, rpe) ?? undefined;
  return {
    date,
    movementId: block.movementId,
    block: block.block as 'strength' | 'oly',
    prescribedKg,
    prescribedReps,
    prescribedSets,
    feel: feelFromRpe(rpe),
    prKey,
    pctOf1rm,
    actualKg: topSet.kg,
    actualReps: topSet.reps,
    actualRpe: rpe,
    estimated1rm,
  };
}

/**
 * La sesión con un bloque cambiado a mano (otro ejercicio, otro peso…). Si se tocan series, reps o carga, el plan serie a serie de la rampa ya no vale y se quita
 * (vuelve el esquema simple); si se cambia el movimiento sin un complejo nuevo, el bloque deja de ser un complejo. La misma regla en hoy y en un día pasado.
 */
export function patchBlock(session: DailySession, index: number, patch: Partial<SessionBlockResult>): DailySession {
  return {
    ...session,
    blocks: session.blocks.map((b, i) =>
      i === index
        ? { ...b, ...patch, ...(!('setPlan' in patch) && ('sets' in patch || 'reps' in patch || 'loadKg' in patch) ? { setPlan: undefined, waveSize: undefined } : {}), ...('movementId' in patch && !('complex' in patch) ? { complex: undefined } : {}) }
        : b,
    ),
    editedByAthlete: true,
  };
}

/** Lo que se anotó de un ejercicio sin series en el registro: en un accesorio las series hechas y el peso; en calentamiento y vuelta a la calma, si no se hizo. */
export interface BlockLog {
  sets?: number;
  kg?: number;
  notDone?: boolean;
}

/**
 * Los bloques con lo que se anotó de cada uno (ver `BlockLog`). `logs` va por posición del bloque; lo que no se tocó no se escribe. Se guarda en la
 * sesión del día al cerrarla.
 */
export function withLoggedBlocks(blocks: SessionBlockResult[], logs: Record<number, BlockLog>): SessionBlockResult[] {
  return blocks.map((b, i) => {
    const log = logs[i];
    if (!log) return b;
    const next: SessionBlockResult = { ...b, ...(log.sets !== undefined ? { loggedSets: log.sets } : {}), ...(log.kg !== undefined ? { loggedKg: log.kg } : {}) };
    if (log.notDone === true) next.notDone = true;
    else if (log.notDone === false) delete next.notDone;
    return next;
  });
}
