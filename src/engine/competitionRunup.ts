import type { Goal, Macrocycle } from '../data/athlete/types';
import { computeCompetitionDay } from './competition';
import { MESOCYCLE_PHASE } from './oneRepMaxTables';
import { addDaysIso, getActiveMacrocycle, isoDiffDays, resolveMacrocyclePhase } from './periodization';
import { nextCompetitionGoal } from './postCompetition';

/**
 * El camino hasta tu próxima competición, para la tarjeta grande de Objetivos: cuántos días faltan, los tramos (tu preparación con el macro, y
 * los 28 días del modo competición: construcción, pico y taper), en cuál estás y una frase de qué toca ahora. Es una lectura: las fechas de los
 * tramos son las mismas que usa `engine/competition.ts` (la ventana empieza 28 días antes; pico a 21; taper los últimos 7).
 */

export type RunupKey = 'preparacion' | 'construccion' | 'pico' | 'taper';

export interface RunupSegment {
  key: RunupKey;
  label: string;
  /** El nombre corto, para cuando no es el tramo de hoy y no cabe el largo. */
  short: string;
  /** Ancho en la barra (0-100). Los tramos cortos tienen un mínimo para que se lean. */
  widthPct: number;
  current: boolean;
}

export interface CompetitionRunup {
  goalId: string;
  eventStart: string;
  eventEnd: string;
  daysTo: number;
  provisional: boolean;
  segments: RunupSegment[];
  /** Dónde está hoy en la barra (0-100). */
  todayPct: number;
  /** Qué toca ahora, en una frase. */
  line: string;
}

/** Días antes de la competición en que empieza cada tramo del modo competición. */
const WINDOW = 28;
const PICO = 21;
const TAPER = 7;
/** Ancho mínimo de un tramo en la barra, para que el taper (7 días) no quede como una raya. */
const MIN_WIDTH = 14;

const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');

/** Reparte el 100 % según los días de cada tramo, con un mínimo por tramo. */
function widths(days: number[]): number[] {
  const total = days.reduce((a, b) => a + b, 0);
  if (total <= 0) return days.map(() => 100 / days.length);
  const raw = days.map((d) => (d / total) * 100);
  const small = raw.map((w) => w < MIN_WIDTH);
  const fixed = small.filter(Boolean).length * MIN_WIDTH;
  const rest = raw.reduce((a, w, i) => a + (small[i] ? 0 : w), 0);
  return raw.map((w, i) => (small[i] ? MIN_WIDTH : rest > 0 ? (w / rest) * (100 - fixed) : 0));
}

export function buildCompetitionRunup(goals: Goal[] | undefined, macrocycles: Macrocycle[], trainingDaysPerWeek: 3 | 4 | 5 | 6, todayIso: string): CompetitionRunup | null {
  const goal = nextCompetitionGoal(goals, todayIso);
  if (!goal) return null;
  const eventStart = goal.targetDate;
  const eventEnd = goal.eventEndDate && goal.eventEndDate >= eventStart ? goal.eventEndDate : eventStart;
  const daysTo = isoDiffDays(todayIso, eventStart);
  const macro = getActiveMacrocycle(macrocycles, todayIso);

  // Desde cuándo se cuenta la preparación: el principio del macro de hoy o, si no hay, el día en que se puso el objetivo (nunca después de hoy).
  const created = goal.createdAt?.slice(0, 10);
  const from = [macro?.startDate, created, todayIso].filter((d): d is string => Boolean(d) && d! <= todayIso).sort()[0] ?? todayIso;
  const windowStart = addDaysIso(eventStart, -WINDOW);

  const spans: { key: RunupKey; label: string; short: string; start: string; end: string }[] = [
    { key: 'preparacion', label: 'Preparación', short: 'Prep.', start: from, end: addDaysIso(windowStart, -1) },
    { key: 'construccion', label: 'Construcción', short: 'Constr.', start: windowStart, end: addDaysIso(eventStart, -PICO - 1) },
    { key: 'pico', label: 'Pico', short: 'Pico', start: addDaysIso(eventStart, -PICO), end: addDaysIso(eventStart, -TAPER - 1) },
    { key: 'taper', label: 'Taper', short: 'Taper', start: addDaysIso(eventStart, -TAPER), end: addDaysIso(eventStart, -1) },
  ];
  // Un tramo que ya no cabe (la competición está cerca y se empezó tarde) no se pinta.
  const visible = spans.filter((s) => s.end >= s.start && s.end >= from);
  const days = visible.map((s) => isoDiffDays(s.start < from ? from : s.start, s.end) + 1);
  const w = widths(days);

  let todayPct = 0;
  let offset = 0;
  const segments: RunupSegment[] = visible.map((s, i) => {
    const start = s.start < from ? from : s.start;
    const current = todayIso >= start && todayIso <= s.end;
    if (current) todayPct = offset + (w[i] * (isoDiffDays(start, todayIso) + 0.5)) / days[i];
    offset += w[i];
    return { key: s.key, label: s.label, short: s.short, widthPct: w[i], current };
  });

  let line: string;
  if (daysTo > WINDOW) {
    const phase = macro ? MESOCYCLE_PHASE[resolveMacrocyclePhase(macro, new Date(`${todayIso}T12:00:00`)).phaseIndex as 1 | 2 | 3 | 4] : null;
    line = `${phase ? `Ahora: ${phase.toLowerCase()} en tu macro. ` : ''}El ${dayText(windowStart)} empieza la cuenta atrás: construcción, pico y taper.`;
  } else {
    const day = computeCompetitionDay(goals, new Date(`${todayIso}T12:00:00`), trainingDaysPerWeek);
    line = day?.guidance || 'Estás en la cuenta atrás de la competición.';
  }

  return { goalId: goal.id, eventStart, eventEnd, daysTo, provisional: Boolean(goal.provisional), segments, todayPct: Math.min(100, Math.max(0, todayPct)), line };
}
