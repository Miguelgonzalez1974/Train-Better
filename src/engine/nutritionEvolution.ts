import type { AthleteProfile, BodyweightEntry, ProgressionRecord, WaistEntry } from '../data/athlete/types';
import { PR_KEY_LABEL } from './responseProfile';
import { TEMPORADA_END, TEMPORADA_START, temporadaDay } from './temporada2027';

/**
 * La pestaña «Evolución» de Nutrición: cómo van el peso (medias semanales), la cintura, el cumplimiento de las comidas y los levantamientos, y
 * una frase que dice si hay que cambiar algo. Los ritmos y los ajustes son los de la tabla «Revisión semanal» del plan de la temporada. Puro.
 */

/** La franja en la que el plan no toca nada: entre 0,2 y 0,4 kg menos por semana. */
export const PLAN_LOSS_KG = { min: 0.2, max: 0.4 };
/** Con menos de esto no cuenta como bajar; por encima de lo otro, se baja demasiado rápido. */
const SLOW_KG = 0.15;
const FAST_KG = 0.5;
/** Semanas que caben en la gráfica. */
export const CHART_WEEKS = 8;

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const isoOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
export const shiftIso = (iso: string, days: number) => isoOf(dayNumber(iso) + days);
/** El lunes de la semana de esa fecha (el día 0 de la cuenta fue jueves). */
export const weekStart = (iso: string) => isoOf(dayNumber(iso) - ((dayNumber(iso) + 3) % 7));
export const decimal = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',').replace(/,0+$/, '');

/** Desde cuándo se mira: en la temporada, desde que empieza; fuera, las últimas ocho semanas. */
export function evolutionFrom(dateIso: string): string {
  return dateIso >= TEMPORADA_START && dateIso <= TEMPORADA_END ? TEMPORADA_START : shiftIso(weekStart(dateIso), -7 * (CHART_WEEKS - 1));
}

export interface WeekWeight {
  monday: string;
  kg: number;
  count: number;
}

/** La media de cada semana con algún pesaje, entre las dos fechas. */
export function weeklyWeights(log: BodyweightEntry[], fromIso: string, toIso: string): WeekWeight[] {
  const weeks = new Map<string, number[]>();
  for (const e of log) {
    if (e.kg <= 0 || e.date < fromIso || e.date > toIso) continue;
    const monday = weekStart(e.date);
    weeks.set(monday, [...(weeks.get(monday) ?? []), e.kg]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monday, kgs]) => ({ monday, kg: kgs.reduce((s, v) => s + v, 0) / kgs.length, count: kgs.length }));
}

/** Kilos por semana (negativo = bajas) en las últimas cuatro semanas con peso; `null` con menos de tres. */
export function weeklyRate(weeks: WeekWeight[]): number | null {
  const recent = weeks.slice(-4);
  if (recent.length < 3) return null;
  const xs = recent.map((w) => dayNumber(w.monday) / 7);
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
  const my = recent.reduce((s, w) => s + w.kg, 0) / recent.length;
  return recent.reduce((s, w, i) => s + (xs[i] - mx) * (w.kg - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
}

/** La franja del plan para una semana: lo que deberías pesar partiendo de la primera media. */
export function planBand(first: WeekWeight, monday: string): { high: number; low: number } {
  const weeks = (dayNumber(monday) - dayNumber(first.monday)) / 7;
  return { high: first.kg - PLAN_LOSS_KG.min * weeks, low: first.kg - PLAN_LOSS_KG.max * weeks };
}

/** La última cintura y lo que ha cambiado desde la primera medida de la ventana. */
export function waistSummary(log: WaistEntry[] | undefined, fromIso: string): { last: WaistEntry; change: number | null } | null {
  const sorted = [...(log ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted[sorted.length - 1];
  if (!last) return null;
  const first = sorted.find((e) => e.date >= fromIso && e.date < last.date);
  return { last, change: first ? last.cm - first.cm : null };
}

export type DayMark = 'plan' | 'corto' | 'pasado' | 'sin-datos';

/** Cómo salió un día: proteína al menos al 90 %, e hidratos ni por debajo del 85 % ni por encima del 115 %. */
export function proteinOk(eaten: number, target: number): boolean {
  return eaten >= target * 0.9;
}
export function carbsOk(eaten: number, target: number): boolean {
  return eaten >= target * 0.85 && eaten <= target * 1.15;
}
export function dayMark(eaten: { count: number; protein: number; carbs: number }, target: { protein: number; carbs: number }): DayMark {
  if (eaten.count === 0) return 'sin-datos';
  if (!proteinOk(eaten.protein, target.protein) || eaten.carbs < target.carbs * 0.85) return 'corto';
  return carbsOk(eaten.carbs, target.carbs) ? 'plan' : 'pasado';
}

const LIFT_ORDER = ['backSquat', 'snatch', 'cleanAndJerk', 'deadlift', 'benchPress', 'frontSquat', 'strictPress', 'clean'];
const wentWell = (r: ProgressionRecord) => r.verdict === 'limpia' || r.verdict === 'hecha';

export interface LiftEvolution {
  rows: { key: string; label: string; first: number; last: number }[];
  /** Levantamientos anotados y cuántos salieron como estaban escritos. */
  total: number;
  ok: number;
}

/** El peso más alto de la primera y la última vez de cada levantamiento, y cuántas veces salió lo escrito. */
export function liftEvolution(records: ProgressionRecord[] | undefined, fromIso: string, toIso: string): LiftEvolution {
  const inRange = (records ?? []).filter((r) => r.date >= fromIso && r.date <= toIso && r.topKg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const rows = LIFT_ORDER.flatMap((key) => {
    const list = inRange.filter((r) => r.key === key);
    return list.length < 2 ? [] : [{ key, label: PR_KEY_LABEL[key] ?? key, first: list[0].topKg, last: list[list.length - 1].topKg }];
  }).slice(0, 4);
  return { rows, total: inRange.length, ok: inRange.filter(wentWell).length };
}

/** En las dos últimas semanas, uno de cada tres levantamientos o más ha salido duro o con fallo (con cuatro anotados como poco). */
export function liftsDropping(records: ProgressionRecord[] | undefined, dateIso: string): boolean {
  const recent = (records ?? []).filter((r) => r.date > shiftIso(dateIso, -14) && r.date <= dateIso);
  return recent.length >= 4 && recent.filter((r) => !wentWell(r)).length * 3 >= recent.length;
}

export interface Verdict {
  tone: 'good' | 'warn' | 'info';
  title: string;
  text: string;
}

/** Qué parte de los últimos catorce días (sin contar hoy) tiene algo apuntado. */
function loggedShare(profile: AthleteProfile, dateIso: string): number {
  const foods = profile.nutritionPrefs?.extraFoods ?? {};
  return Array.from({ length: 14 }, (_, i) => shiftIso(dateIso, -(i + 1))).filter((d) => (foods[d]?.length ?? 0) > 0).length / 14;
}

/** La frase de arriba: si vas bien y, si no, qué cambiar. */
export function evolutionVerdict(profile: AthleteProfile, dateIso: string): Verdict {
  if (dateIso < TEMPORADA_START) return { tone: 'info', title: 'El plan empieza el 4 de enero', text: 'Hasta entonces, ve pesándote y apuntando lo que comes.' };
  if (temporadaDay(dateIso)?.week.block === 'tests') return { tone: 'info', title: 'Semana de test', text: 'Sin déficit: come el plan de test y no mires la báscula.' };
  const from = evolutionFrom(dateIso);
  const weeks = weeklyWeights(profile.bodyweightLog ?? [], from, dateIso);
  const rate = weeklyRate(weeks);
  if (rate === null) return { tone: 'info', title: 'Todavía no puedo decirlo', text: 'Pésate tres mañanas por semana: con tres semanas de peso te digo si vas bien.' };
  if (rate < -FAST_KG) return { tone: 'warn', title: 'Bajas demasiado rápido', text: `Pierdes ${decimal(-rate)} kg por semana. Añade unos 35 g de hidratos en los días fuertes.` };
  const records = profile.progressionLog;
  if (liftsDropping(records, dateIso)) return { tone: 'warn', title: 'Estás rindiendo menos', text: 'Varios levantamientos han salido duros o fallados. Suma 50 g de hidratos en los días fuertes.' };
  if (rate <= -SLOW_KG) {
    const fine = liftEvolution(records, shiftIso(dateIso, -13), dateIso);
    const lifts = fine.total >= 4 ? ' y los levantamientos salen' : '';
    return { tone: 'good', title: 'Vas bien', text: `Bajas ${decimal(-rate)} kg por semana${lifts}. No cambies nada.` };
  }
  const waist = waistSummary(profile.waistLog, from);
  if (waist?.change !== null && waist !== null && waist.change <= -1) {
    return { tone: 'good', title: 'Vas bien', text: `El peso casi no se mueve, pero la cintura baja ${decimal(-waist.change)} cm. No cambies nada.` };
  }
  const recent = weeks.slice(-4);
  if (dayNumber(recent[recent.length - 1].monday) - dayNumber(recent[0].monday) < 21) {
    return { tone: 'info', title: 'Bajas poco todavía', text: 'Dale una semana más antes de cambiar nada.' };
  }
  return {
    tone: 'warn',
    title: 'Llevas tres semanas sin bajar',
    text:
      loggedShare(profile, dateIso) < 0.5
        ? 'Antes de recortar, apunta las comidas unos días: sin eso no se sabe si estás siguiendo el plan.'
        : 'Quita unos 35 g de hidratos el jueves y el domingo.',
  };
}
