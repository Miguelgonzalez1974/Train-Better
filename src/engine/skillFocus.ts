import type { Goal, SessionBlockResult } from '../data/athlete/types';
import { getSkillProgressionFor, SKILL_PROGRESSIONS } from '../data/movements/skillProgressions';
import { pickPriorityGoal } from './goalPriority';
import {
  HANDSTAND_WALK_LADDER,
  MU_LADDERS,
  SKILL_WAVE_WEEKS,
  type MuKind,
  type SkillFocusKey,
  type SkillLadderStep,
  type SkillWaveWeek,
} from '../data/movements/skillFocusLadders';

/**
 * El foco de skill: handstand walk y muscle-up, con progresión de verdad. Cada semana lleva 3 días de skill: una semana 2 de muscle-up y 1 de
 * handstand walk, y la siguiente al revés. Cada habilidad sube por su escalera (`skillFocusLadders.ts`), un paso cada 4 semanas (una ola: series y
 * repeticiones que suben y una semana de test). El nivel de partida y el paso actual los marca el atleta en Objetivos → Cómo programa el coach;
 * cambiar el paso lo hace empezar hoy.
 *
 * El paso también responde a cómo salió (`SkillOutcome`, que se marca al cerrar la sesión): una semana con un «no salió» en el test repite la ola, tres
 * semanas limpias seguidas suben antes de tiempo y dos semanas seguidas sin salir bajan un paso. Sin resultados anotados manda solo el calendario.
 *
 * Puro y determinista: el mismo día da el mismo bloque en cualquier dispositivo, sin historial ni azar.
 */

export type { MuKind, SkillFocusKey } from '../data/movements/skillFocusLadders';
export { SKILL_WAVE_WEEKS } from '../data/movements/skillFocusLadders';

/** Dónde está una habilidad en su escalera: el paso base y desde qué día se cuenta (cada 4 semanas pasa al siguiente). */
export interface SkillTrack {
  step: number;
  /** yyyy-mm-dd. */
  since: string;
}

/** Cómo salió el skill de un día: limpio (sin fallos), justo (salió con esfuerzo) o no salió. */
export type SkillOutcome = 'limpio' | 'justo' | 'no';

export interface SkillResult {
  date: string;
  outcome: SkillOutcome;
}

export interface SkillFocusSettings {
  muKind?: MuKind;
  mu?: SkillTrack;
  hsw?: SkillTrack;
  /** Días en que marcaste que no habías hecho el skill, por habilidad: una semana entera sin hacerla no cuenta y se repite. */
  missed?: { mu?: string[]; hsw?: string[] };
  /** Cómo salió cada día de skill hecho, por habilidad (lo más reciente al final). */
  /** Por clave: `mu`, `hsw` o el movimiento objetivo de un árbol de gimnásticos (`strict-pull-up`, `handstand-push-up`…). */
  results?: Record<string, SkillResult[]>;
}

const MISSED_LIMIT = 60;
const RESULTS_LIMIT = 80;
/** Semanas limpias seguidas que suben un paso antes de acabar la ola. */
export const SKILL_PROMOTE_WEEKS = 3;
/** Semanas seguidas sin salir que bajan un paso. */
export const SKILL_DEMOTE_WEEKS = 2;

/** A qué habilidad pertenecen los movimientos de un bloque de skill (el último manda: es el paso, no el calentamiento), o null si no es del foco. */
export function skillOfEntries(movementIds: string[]): SkillFocusKey | null {
  for (const id of [...movementIds].reverse()) {
    if (HANDSTAND_WALK_LADDER.some((s) => s.movementId === id)) return 'hsw';
    if (Object.values(MU_LADDERS).some((ladder) => ladder.some((s) => s.movementId === id))) return 'mu';
  }
  return null;
}

/** Apunta (o borra, con `skill` null) que el skill de `dateIso` no se hizo. Devuelve lo mismo que había si no cambia nada. */
export function withSkillMiss(settings: SkillFocusSettings | undefined, dateIso: string, skill: SkillFocusKey | null): SkillFocusSettings | undefined {
  const missed = settings?.missed;
  const had = Boolean(missed?.mu?.includes(dateIso) || missed?.hsw?.includes(dateIso));
  if (!skill && !had) return settings;
  const without = (list: string[] | undefined) => (list ?? []).filter((d) => d !== dateIso);
  const next = { mu: without(missed?.mu), hsw: without(missed?.hsw) };
  if (skill) next[skill] = [...next[skill], dateIso].sort().slice(-MISSED_LIMIT);
  return { ...settings, missed: next };
}

/** Apunta (o borra, con `outcome` null) cómo salió el skill de `dateIso` para `key` (`mu`, `hsw` o el objetivo de un árbol). Devuelve lo mismo que había si no cambia nada. */
export function withSkillResult(settings: SkillFocusSettings | undefined, dateIso: string, key: string | null, outcome: SkillOutcome | null): SkillFocusSettings | undefined {
  const results = settings?.results ?? {};
  const had = Object.values(results).some((list) => list.some((r) => r.date === dateIso));
  if ((!key || !outcome) && !had) return settings;
  const next: Record<string, SkillResult[]> = {};
  for (const [k, list] of Object.entries(results)) next[k] = list.filter((r) => r.date !== dateIso);
  if (key && outcome) next[key] = [...(next[key] ?? []), { date: dateIso, outcome }].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-RESULTS_LIMIT);
  return { ...settings, results: next };
}

/** Objetivos de gimnásticos que ya cubre el foco de skill (handstand walk y muscle-up): no los desplaza un árbol. */
export const SKILL_FOCUS_TARGETS = new Set(['handstand-walk', 'bar-muscle-up', 'ring-muscle-up']);

/** ¿Alguno de estos movimientos es un paso de una escalera con seguimiento (el foco o un árbol de gimnásticos)? Si sí, el cierre pregunta cómo salió. */
export function isTrackedSkillEntries(movementIds: string[]): boolean {
  return skillOfEntries(movementIds) !== null || SKILL_PROGRESSIONS.some((p) => p.steps.some((s) => movementIds.includes(s.movementId)));
}

/**
 * A qué seguimiento pertenece el resultado de un bloque de skill: `mu` o `hsw` (el foco), o el movimiento objetivo del árbol de gimnásticos que
 * manda ese día (un objetivo «mejorar gimnásticos» de otra habilidad con árbol, fuera de los jueves, que siempre son del foco). Null si no es de ninguno.
 */
export function skillResultKey(movementIds: string[], goals: Goal[] | undefined, dateIso: string): string | null {
  const goal = pickPriorityGoal(goals ?? [], (g) => g.type === 'mejorar-gimnasticos' && Boolean(g.movementId));
  const progression = goal?.movementId ? getSkillProgressionFor(goal.movementId) : undefined;
  const thursday = new Date(`${dateIso}T12:00:00`).getDay() === 4;
  if (progression && !SKILL_FOCUS_TARGETS.has(progression.targetMovementId) && !thursday) {
    const ids = new Set([...progression.steps.map((s) => s.movementId), progression.targetMovementId]);
    if (movementIds.some((id) => ids.has(id))) return progression.targetMovementId;
  }
  return skillOfEntries(movementIds);
}

/**
 * Lo que cómo salieron las semanas de un árbol de gimnásticos cambia en su escalón: `offset` pasos (tres semanas limpias seguidas suman uno, dos
 * fallidas seguidas restan uno) y `failed`, los días que no salieron, que no cuentan como sesiones de práctica. Una semana (7 días desde `since`)
 * es limpia si hubo algún limpio y ningún «no salió», fallida si hubo «no salió» y ningún limpio, y justa en otro caso; la semana en curso no cuenta.
 */
export function treeAdjustment(results: SkillResult[] | undefined, since: string, dateIso: string): { offset: number; failed: number } {
  const list = (results ?? []).filter((r) => r.date >= since && r.date < dateIso);
  const failed = list.filter((r) => r.outcome === 'no').length;
  let offset = 0;
  let good = 0;
  let fail = 0;
  const today = dayNumber(dateIso);
  for (let d = dayNumber(since), guard = 0; d + 7 <= today && guard < 500; d += 7, guard++) {
    const from = isoOf(d);
    const to = isoOf(d + 7);
    const week = list.filter((r) => r.date >= from && r.date < to);
    if (week.length === 0) continue;
    const bad = week.some((r) => r.outcome === 'no');
    const clean = week.some((r) => r.outcome === 'limpio');
    const score = bad && !clean ? 'fail' : clean && !bad ? 'good' : 'ok';
    fail = score === 'fail' ? fail + 1 : 0;
    good = score === 'good' ? good + 1 : 0;
    if (fail >= SKILL_DEMOTE_WEEKS) {
      offset -= 1;
      fail = 0;
      good = 0;
    } else if (good >= SKILL_PROMOTE_WEEKS) {
      offset += 1;
      good = 0;
    }
  }
  return { offset, failed };
}

/** Semanas ya pasadas que no cuentan: en las que marcaste como no hechos todos los días de esa habilidad. */
function lostWeeks(settings: SkillFocusSettings | undefined, skill: SkillFocusKey, since: string, dateIso: string): number {
  const byWeek = new Map<number, string[]>();
  for (const d of settings?.missed?.[skill] ?? []) {
    if (d < since || mondayNumber(d) >= mondayNumber(dateIso)) continue;
    byWeek.set(mondayNumber(d), [...(byWeek.get(mondayNumber(d)) ?? []), d]);
  }
  return [...byWeek.values()].filter((days) => days.length >= skillWeekSplit(days[0])[skill]).length;
}

/** Sin nada guardado, el foco arranca el primer lunes tras ponerlo (la semana que empieza el 23 nov 2026), en el primer paso de cada escalera. */
export const SKILL_FOCUS_START = '2026-11-23';
/** Lunes de la primera semana tipo A (2 muscle-up + 1 handstand walk); las semanas pares desde aquí son A y las impares B. */
const WEEK_ANCHOR = '2026-11-23';

/** Sesiones de skill por semana. */
export const SKILL_SESSIONS_PER_WEEK = 3;

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};
const mondayNumber = (iso: string): number => {
  const dn = dayNumber(iso);
  return dn - ((dn + 3) % 7);
};

/** La escalera de una habilidad (la del muscle-up depende de si es en barra o en anillas). */
export function skillLadder(skill: SkillFocusKey, muKind: MuKind = 'bar'): SkillLadderStep[] {
  return skill === 'hsw' ? HANDSTAND_WALK_LADDER : MU_LADDERS[muKind];
}

export function skillLabel(skill: SkillFocusKey, muKind: MuKind = 'bar'): string {
  return skill === 'hsw' ? 'Handstand walk' : muKind === 'ring' ? 'Muscle-up en anillas' : 'Muscle-up en barra';
}

/** Qué habilidad toca en cada uno de los 3 días de skill de la semana: A = muscle-up, handstand walk, muscle-up; B = al revés. */
export function skillOfSlot(dateIso: string, slot: number): SkillFocusKey {
  const week = Math.floor((mondayNumber(dateIso) - mondayNumber(WEEK_ANCHOR)) / 7);
  const weekA = ((week % 2) + 2) % 2 === 0;
  const pattern: SkillFocusKey[] = weekA ? ['mu', 'hsw', 'mu'] : ['hsw', 'mu', 'hsw'];
  return pattern[((slot % SKILL_SESSIONS_PER_WEEK) + SKILL_SESSIONS_PER_WEEK) % SKILL_SESSIONS_PER_WEEK];
}

/** Cuántos días de la semana de `dateIso` son de cada habilidad. */
export function skillWeekSplit(dateIso: string): { mu: number; hsw: number } {
  let mu = 0;
  for (let s = 0; s < SKILL_SESSIONS_PER_WEEK; s++) if (skillOfSlot(dateIso, s) === 'mu') mu++;
  return { mu, hsw: SKILL_SESSIONS_PER_WEEK - mu };
}

export interface SkillPosition {
  /** Paso de la escalera (0 = el primero). */
  stepIndex: number;
  stepCount: number;
  /** Semana de la ola del paso (0-3; la 3 es el test). */
  waveWeek: number;
  /** Primer día en que se pasa al siguiente paso, o null si ya es el último. */
  nextStepFrom: string | null;
}

const isoOf = (dayNum: number): string => new Date(dayNum * 86400000).toISOString().slice(0, 10);

/** El paso base y desde cuándo cuenta, tal como lo marcó el atleta (o el arranque por defecto). */
function baseTrack(settings: SkillFocusSettings | undefined, skill: SkillFocusKey): SkillTrack {
  return (skill === 'hsw' ? settings?.hsw : settings?.mu) ?? { step: 0, since: SKILL_FOCUS_START };
}

/** Dónde está una habilidad un día dado solo por el calendario: el paso base se mantiene 4 semanas y luego sube solo, hasta el último paso, donde la ola se repite. */
function calendarPosition(settings: SkillFocusSettings | undefined, skill: SkillFocusKey, track: SkillTrack, dateIso: string): SkillPosition {
  const ladder = skillLadder(skill, settings?.muKind);
  const base = Math.min(ladder.length - 1, Math.max(0, Math.round(track.step)));
  const lost = lostWeeks(settings, skill, track.since, dateIso);
  const weeks = Math.max(0, Math.floor((dayNumber(dateIso) - dayNumber(track.since)) / 7) - lost);
  const advance = Math.floor(weeks / SKILL_WAVE_WEEKS);
  const stepIndex = Math.min(ladder.length - 1, base + advance);
  const atTop = stepIndex >= ladder.length - 1;
  const waveWeek = weeks % SKILL_WAVE_WEEKS;
  let nextStepFrom: string | null = null;
  if (!atTop) nextStepFrom = isoOf(dayNumber(track.since) + ((advance + 1) * SKILL_WAVE_WEEKS + lost) * 7);
  return { stepIndex, stepCount: ladder.length, waveWeek, nextStepFrom };
}

/**
 * El punto de partida que de verdad vale hoy: el que marcó el atleta, movido por cómo fueron saliendo las semanas ya cerradas. Se repasa semana a
 * semana (7 días desde `since`): una semana es «limpia» si hubo algún limpio y ningún «no salió», «fallida» si hubo «no salió» y ningún limpio, y
 * «justa» en otro caso; una semana sin resultados no cambia nada. Dos fallidas seguidas bajan un paso; un fallo en la semana de test repite la ola;
 * tres limpias seguidas suben un paso. Cada cambio reinicia la ola en la semana siguiente. Sin resultados devuelve el punto de partida tal cual.
 */
function effectiveTrack(settings: SkillFocusSettings | undefined, skill: SkillFocusKey, dateIso: string): SkillTrack {
  let track = baseTrack(settings, skill);
  const results = settings?.results?.[skill];
  if (!results || results.length === 0) return track;
  const ladderLength = skillLadder(skill, settings?.muKind).length;
  const today = dayNumber(dateIso);
  let d = dayNumber(track.since);
  let good = 0;
  let fail = 0;
  for (let guard = 0; d + 7 <= today && guard < 500; guard++, d += 7) {
    const from = isoOf(d);
    const to = isoOf(d + 7);
    const week = results.filter((r) => r.date >= from && r.date < to);
    if (week.length === 0) continue;
    const bad = week.some((r) => r.outcome === 'no');
    const clean = week.some((r) => r.outcome === 'limpio');
    const score = bad && !clean ? 'fail' : clean && !bad ? 'good' : 'ok';
    fail = score === 'fail' ? fail + 1 : 0;
    good = score === 'good' ? good + 1 : 0;
    const pos = calendarPosition(settings, skill, track, from);
    if (fail >= SKILL_DEMOTE_WEEKS && pos.stepIndex > 0) {
      track = { step: pos.stepIndex - 1, since: to };
      good = 0;
      fail = 0;
    } else if (pos.waveWeek === SKILL_WAVE_WEEKS - 1 && score === 'fail') {
      track = { step: pos.stepIndex, since: to };
      good = 0;
    } else if (good >= SKILL_PROMOTE_WEEKS && pos.stepIndex < ladderLength - 1) {
      track = { step: pos.stepIndex + 1, since: to };
      good = 0;
    }
  }
  return track;
}

/** Dónde está una habilidad un día dado: el calendario de su ola, ajustado por cómo salieron las semanas anteriores (ver `effectiveTrack`). */
export function skillPosition(settings: SkillFocusSettings | undefined, skill: SkillFocusKey, dateIso: string): SkillPosition {
  return calendarPosition(settings, skill, effectiveTrack(settings, skill, dateIso), dateIso);
}

function entriesFor(settings: SkillFocusSettings | undefined, skill: SkillFocusKey, dateIso: string, ownPlanLine?: string): SessionBlockResult[] {
  const muKind = settings?.muKind ?? 'bar';
  const ladder = skillLadder(skill, muKind);
  const pos = skillPosition(settings, skill, dateIso);
  const step = ladder[pos.stepIndex];
  const week: SkillWaveWeek = step.wave[pos.waveWeek];
  const split = skillWeekSplit(dateIso);
  const name = skillLabel(skill, muKind);
  const isTest = pos.waveWeek === SKILL_WAVE_WEEKS - 1;
  const atTop = pos.stepIndex >= pos.stepCount - 1;
  const planLine = ownPlanLine ?? `Esta semana: ${split.mu} de muscle-up y ${split.hsw} de handstand walk; la semana que viene, al revés.`;
  const testLine = isTest
    ? atTop
      ? ' Semana de test: anota tu marca; la ola vuelve a empezar la semana que viene con más exigencia.'
      : ' Semana de test del paso: si sale, la semana que viene empieza el siguiente paso solo; si no sale, la ola se repite. Marca cómo salió al cerrar la sesión.'
    : '';
  const out: SessionBlockResult[] = [];
  // Un paso por debajo, ligero y primero: prepara el patrón antes de lo difícil.
  if (pos.stepIndex > 0) {
    const feeder = ladder[pos.stepIndex - 1];
    out.push({
      block: 'skill',
      movementId: feeder.movementId,
      sets: 2,
      reps: feeder.wave[0].reps,
      notes: `Calentamiento técnico — el paso anterior (${feeder.label}), ligero: prepara el patrón antes de lo difícil.`,
    });
  }
  out.push({
    block: 'skill',
    movementId: step.movementId,
    sets: week.sets,
    reps: week.reps,
    notes: `${name} · paso ${pos.stepIndex + 1} de ${pos.stepCount} (${step.label}), semana ${pos.waveWeek + 1} de ${SKILL_WAVE_WEEKS}. ${step.cue} ${week.tip}${testLine} ${planLine}`,
  });
  return out;
}

function lightEntriesFor(settings: SkillFocusSettings | undefined, skill: SkillFocusKey, dateIso: string): SessionBlockResult[] {
  const muKind = settings?.muKind ?? 'bar';
  const ladder = skillLadder(skill, muKind);
  const step = ladder[Math.max(0, skillPosition(settings, skill, dateIso).stepIndex - 1)];
  return [
    {
      block: 'skill',
      movementId: step.movementId,
      sets: 3,
      reps: step.wave[0].reps,
      notes: `${skillLabel(skill, muKind)} · día de recuperación: técnica ligera (${step.label}), sin buscar fatiga ni marca. ${step.cue}`,
    },
  ];
}

/**
 * El skill de una habilidad concreta un día (para un plan que dice él qué toca cada día): su paso de hoy o, en día suave, solo técnica ligera.
 * `planLine` sustituye a la frase del reparto semanal. Vacío si la molestia lo impide.
 */
export function skillEntriesOf(
  settings: SkillFocusSettings | undefined,
  skill: SkillFocusKey,
  dateIso: string,
  isAvoided: (movementId: string) => boolean,
  light: boolean,
  planLine: string,
): SessionBlockResult[] {
  const entries = light ? lightEntriesFor(settings, skill, dateIso) : entriesFor(settings, skill, dateIso, planLine);
  return entries.some((e) => isAvoided(e.movementId)) ? [] : entries;
}

/**
 * El bloque de skill de un día: la habilidad que toca ese día de la semana (según el hueco 0, 1 o 2 entre los 3 días de skill) y su paso de hoy.
 * Si la habilidad de hoy toca un patrón con molestia (`isAvoided`), cae a la otra; si ninguna se puede, no hay foco hoy (null) y se sigue con la
 * rotación de siempre.
 */
export function buildSkillFocusEntries(
  settings: SkillFocusSettings | undefined,
  dateIso: string,
  slot: number,
  isAvoided: (movementId: string) => boolean,
  /** Día de recuperación: solo técnica ligera con el paso anterior, sin test ni marca. */
  light = false,
): SessionBlockResult[] | null {
  const first = skillOfSlot(dateIso, slot);
  const order: SkillFocusKey[] = first === 'mu' ? ['mu', 'hsw'] : ['hsw', 'mu'];
  for (const skill of order) {
    const entries = light ? lightEntriesFor(settings, skill, dateIso) : entriesFor(settings, skill, dateIso);
    if (!entries.some((e) => isAvoided(e.movementId))) return entries;
  }
  return null;
}
