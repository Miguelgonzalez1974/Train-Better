import type { AthleteProfile, LevelTestKey, LevelTestPostpone, SessionHistoryEntry } from '../data/athlete/types';
import { scaledTestResults, testResults, testTargets, testDateText, timeText, TEST_LABEL } from './levelReference';
import { addDaysIso, isoDiffDays } from './periodization';
import { TEMPORADA_END, TEMPORADA_ID, TEMPORADA_START, TEMPORADA_WEEKS, temporadaDay, temporadaMonday } from './temporada2027';

/**
 * Los tests de «Tu nivel» que programa el coach: Fran, remo 2 km y carrera 5 km, uno cada 4 semanas y rotando (cada uno se repite a las 12).
 * Cada hueco de 4 semanas empieza en lunes; el test sale ese lunes en lugar del WOD de referencia. Si ese día no toca (competición cerca, vuelta
 * tras un parón, preparación baja, molestia o porque lo aplazas), se vuelve a ofrecer el lunes siguiente mientras quede hueco; si no, espera al
 * siguiente turno. No guarda estado: sale de la fecha, de tus resultados y de los lunes que hayas aplazado. Puro.
 */
export const TEST_ROTATION: LevelTestKey[] = ['fran', 'row2k', 'run5k'];
/** El primer lunes del calendario de tests. */
export const TEST_PLAN_ANCHOR = '2026-11-30';
export const TEST_SLOT_DAYS = 28;
/** Un resultado hecho por tu cuenta hasta dos semanas antes del hueco ya vale: no se te vuelve a pedir. */
export const TEST_EARLY_DAYS = 14;
/** Con cuántos días de antelación se avisa. */
export const TEST_NOTICE_DAYS = 7;

/** El WOD de referencia de cada test (`data/movements/benchmarkWods.ts`). */
export const TEST_WOD_ID: Record<LevelTestKey, string> = { fran: 'fran', row2k: '2k-row', run5k: '5k-run' };

export const POSTPONE_TEXT: Record<LevelTestPostpone, string> = {
  tu: 'lo has pedido',
  competicion: 'tienes la competición cerca',
  rampa: 'estás volviendo tras un parón',
  descarga: 'toca descargar',
  preparacion: 'llegas con la preparación baja',
  maximo: 'ese día ya hay un test de máximos',
  molestia: 'tienes una molestia que lo desaconseja',
};

export const testName = (key: LevelTestKey) => TEST_LABEL[key];

export const testPlanEnabled = (profile: AthleteProfile) => profile.testPlan?.enabled !== false;

export interface TestSlot {
  key: LevelTestKey;
  /** El lunes en que empieza el hueco. */
  start: string;
  index: number;
}

/** El hueco de 4 semanas en el que cae una fecha; null antes del primero. */
export function testSlotOf(dateIso: string): TestSlot | null {
  const days = isoDiffDays(TEST_PLAN_ANCHOR, dateIso);
  if (days < 0) return null;
  return slotAt(Math.floor(days / TEST_SLOT_DAYS));
}

function slotAt(index: number): TestSlot {
  return { key: TEST_ROTATION[index % TEST_ROTATION.length], start: addDaysIso(TEST_PLAN_ANCHOR, index * TEST_SLOT_DAYS), index };
}

/** El test de ese hueco ya está hecho (en Rx o escalado) antes de `beforeIso`. */
function slotDone(profile: AthleteProfile, history: SessionHistoryEntry[], slot: TestSlot, beforeIso: string): boolean {
  const from = addDaysIso(slot.start, -TEST_EARLY_DAYS);
  const dates = [...testResults(profile, history, slot.key), ...scaledTestResults(profile, history, slot.key)].map((r) => r.date);
  return dates.some((d) => d >= from && d < beforeIso);
}

const isMonday = (dateIso: string) => isoDiffDays(TEST_PLAN_ANCHOR, dateIso) % 7 === 0;

const inTemporada = (profile: AthleteProfile) => Boolean(profile.macrocycles?.some((m) => m.plan === TEMPORADA_ID));

/**
 * Con la temporada 2027, los tres tests tienen su día en las semanas 1 y 25, así que los de cada 4 semanas no salen justo antes ni
 * después: empiezan con el turno de febrero y paran el 14 de junio.
 */
function temporadaCovers(profile: AthleteProfile, dateIso: string, slot: TestSlot): boolean {
  if (!inTemporada(profile) || dateIso < TEMPORADA_START || dateIso > TEMPORADA_END) return false;
  return slot.start < '2027-02-01' || dateIso >= '2027-06-14';
}

/** Los tests que el plan de la temporada pone en sus semanas de tests, desde hoy. */
function temporadaTests(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): UpcomingTest[] {
  if (!inTemporada(profile)) return [];
  const doneToday = history.some((e) => e.date === todayIso);
  return TEMPORADA_WEEKS.filter((w) => w.block === 'tests').flatMap((w) =>
    [0, 1, 2, 3, 4, 5].flatMap((i) => {
      const date = addDaysIso(temporadaMonday(w.n), i);
      const key = temporadaDay(date)?.testWod;
      return key && date >= todayIso && !(date === todayIso && doneToday) ? [{ key, date }] : [];
    }),
  );
}

/** El test que correspondería a ese día (un lunes con el hueco pendiente), sin mirar si has podido aplazarlo o si el día lo permite. */
export function testCandidate(profile: AthleteProfile, history: SessionHistoryEntry[], dateIso: string): TestSlot | null {
  if (!testPlanEnabled(profile) || !isMonday(dateIso)) return null;
  const slot = testSlotOf(dateIso);
  if (!slot || temporadaCovers(profile, dateIso, slot) || slotDone(profile, history, slot, dateIso)) return null;
  return slot;
}

export const testSkippedByAthlete = (profile: AthleteProfile, dateIso: string) => (profile.testPlan?.skipped ?? []).includes(dateIso);

export interface UpcomingTest {
  key: LevelTestKey;
  date: string;
}

/** Los próximos tests desde hoy (hoy incluido), contando lo ya hecho y lo que has aplazado. Lo que el coach aplace por tu estado se sabrá ese día. */
export function upcomingTests(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string, count = 3): UpcomingTest[] {
  if (!testPlanEnabled(profile)) return [];
  const out: UpcomingTest[] = [];
  const first = testSlotOf(todayIso)?.index ?? 0;
  const doneToday = [...history].some((e) => e.date === todayIso);
  for (let index = first; out.length < count && index < first + count + 6; index++) {
    const slot = slotAt(index);
    if (slotDone(profile, history, slot, addDaysIso(todayIso, 1))) continue;
    for (let week = 0; week < TEST_SLOT_DAYS / 7; week++) {
      const date = addDaysIso(slot.start, week * 7);
      if (date < todayIso || (date === todayIso && doneToday) || testSkippedByAthlete(profile, date) || temporadaCovers(profile, date, slot)) continue;
      out.push({ key: slot.key, date });
      break;
    }
  }
  return [...out, ...temporadaTests(profile, history, todayIso)].sort((a, b) => a.date.localeCompare(b.date)).slice(0, count);
}

/** El siguiente turno del mismo test después de una fecha (12 semanas más tarde). */
export function nextTestOfSameKind(dateIso: string): string | null {
  const slot = testSlotOf(dateIso);
  return slot ? slotAt(slot.index + TEST_ROTATION.length).start : null;
}

/**
 * Cuándo vuelve un test que no sale ese lunes: el siguiente lunes libre de su mismo hueco de 4 semanas y, si no queda ninguno, el primero libre
 * de su siguiente turno. No es lo mismo que `upcomingTests`, que para un aplazamiento del coach sigue contando ese mismo lunes.
 */
export function testRetryDate(profile: AthleteProfile, dateIso: string): string | null {
  const slot = testPlanEnabled(profile) ? testSlotOf(dateIso) : null;
  if (!slot) return null;
  for (const index of [slot.index, slot.index + TEST_ROTATION.length]) {
    const { start } = slotAt(index);
    for (let week = 0; week < TEST_SLOT_DAYS / 7; week++) {
      const date = addDaysIso(start, week * 7);
      if (date > dateIso && !testSkippedByAthlete(profile, date)) return date;
    }
  }
  return null;
}

/** El aviso previo: el próximo test si cae dentro de la semana que viene (sin contar hoy). */
export function testNotice(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): (UpcomingTest & { inDays: number }) | null {
  const next = upcomingTests(profile, history, todayIso, 1)[0];
  // Los de la temporada ya se ven en el plan y no se pueden mover.
  if (!next || (inTemporada(profile) && temporadaDay(next.date)?.testWod)) return null;
  const inDays = isoDiffDays(todayIso, next.date);
  return inDays >= 1 && inDays <= TEST_NOTICE_DAYS ? { ...next, inDays } : null;
}

/** Lo que se hace en cada test, con su Rx. */
export const TEST_PRESCRIPTION: Record<LevelTestKey, string> = {
  fran: '21-15-9 thruster (43 kg) y pull-up, por tiempo.',
  row2k: '2000 m de remo, por tiempo.',
  run5k: '5 km corriendo, por tiempo.',
};

export interface TestBriefing {
  key: LevelTestKey;
  name: string;
  prescription: string;
  /** Los tiempos que piden los dos primeros escalones («8:08 o menos»); vacío sin referencia o sin año de nacimiento. */
  targets: { zone: string; seconds: number }[];
  /** Tu último resultado anterior a ese día. */
  previous: { date: string; seconds: number } | null;
}

export function testBriefing(profile: AthleteProfile, history: SessionHistoryEntry[], key: LevelTestKey, dateIso: string): TestBriefing {
  const age = profile.birthYear ? Number(dateIso.slice(0, 4)) - profile.birthYear : null;
  const previous = testResults(profile, history, key).find((r) => r.date < dateIso) ?? null;
  return {
    key,
    name: testName(key),
    prescription: TEST_PRESCRIPTION[key],
    targets: testTargets(key, age),
    previous: previous ? { date: previous.date, seconds: previous.seconds } : null,
  };
}

/** La nota del WOD de un test: qué es, a qué apuntar y por qué va primero. */
export function testNote(brief: TestBriefing): string {
  const targets = brief.targets.map((t) => `${t.zone}: ${timeText(t.seconds)} o menos`).join(' · ');
  const previous = brief.previous ? ` Tu marca anterior: ${timeText(brief.previous.seconds)} (${testDateText(brief.previous.date)}).` : ' Aún no tienes marca: será tu punto de partida.';
  return `Test de nivel: ${brief.name} — ${brief.prescription}${targets ? ` Para ${targets}.` : ''}${previous} Hazlo antes de la fuerza, que hoy va ligera, y apunta el tiempo tal cual salga.`;
}

/** Aplazar un lunes: se guarda la fecha y el hueco lo vuelve a ofrecer la semana siguiente. */
export function withTestSkipped(profile: AthleteProfile, dateIso: string): AthleteProfile {
  const skipped = [...new Set([...(profile.testPlan?.skipped ?? []), dateIso])].sort().slice(-30);
  return { ...profile, testPlan: { ...profile.testPlan, skipped } };
}
