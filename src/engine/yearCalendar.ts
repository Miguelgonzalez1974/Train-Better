import type { AthleteProfile, LevelTestKey, SessionHistoryEntry, WorkSetEntry } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { allLevelResults, wodTitleOfKey } from './levelCategories';
import { OLY_KEYS, PR_KEY_LABEL } from './responseProfile';

/**
 * El año de un vistazo: qué días se entrenó y qué días se batió una marca. El historial solo guarda las últimas 30 sesiones, así que se tira de los
 * registros largos (`trainingDatesLog`, `prLog`, `levelLog`, `workLog`). Puro: nada de reloj ni de almacenamiento.
 */

export type PrType = 'fuerza' | 'oly' | 'wod';

export interface DayPr {
  date: string;
  type: PrType;
  /** «Back Squat 105 kg», «Fran en 5:42». */
  title: string;
  /** Cuánto mejora: «2,5 kg más», «18 s menos». */
  gain: string;
}

export interface YearData {
  trained: Set<string>;
  prs: Map<string, DayPr[]>;
}

type Source = Pick<AthleteProfile, 'trainingDatesLog' | 'workouts' | 'companionLog' | 'prLog' | 'levelLog' | 'levelTests' | 'wodLog' | 'prs'>;

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

/** Marcas de barra: cada vez que una marca supera a la mayor de días anteriores. La primera de cada levantamiento es el punto de partida. */
function liftPrs(prLog: AthleteProfile['prLog']): DayPr[] {
  const byKey = new Map<string, Map<string, number>>();
  for (const e of prLog ?? []) {
    if (!(e.kg > 0)) continue;
    const days = byKey.get(e.key) ?? new Map<string, number>();
    days.set(e.date, Math.max(days.get(e.date) ?? 0, e.kg));
    byKey.set(e.key, days);
  }
  const out: DayPr[] = [];
  for (const [key, days] of byKey) {
    let best = 0;
    for (const [date, kg] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (best > 0 && kg > best) out.push({ date, type: OLY_KEYS.has(key) ? 'oly' : 'fuerza', title: `${PR_KEY_LABEL[key] ?? key} ${num(kg)} kg`, gain: `${num(kg - best)} kg más` });
      best = Math.max(best, kg);
    }
  }
  return out;
}

const TEST_NAME: Record<LevelTestKey, string> = { fran: 'Fran', row2k: 'Remo 2 km', run5k: 'Carrera 5 km' };

interface WodMark {
  date: string;
  name: string;
  scoreType: 'time' | 'reps' | 'load' | 'rounds+reps';
  value: number;
  /** Parado en el time cap: cuenta como referencia, pero no es un récord. */
  capped: boolean;
}

/** Marcas de WOD: solo al repetir uno (o un test) y mejorar lo anterior. Solo resultados en Rx, como «Tu nivel». */
function wodPrs(profile: Source, history: SessionHistoryEntry[]): DayPr[] {
  const capped = new Set(history.flatMap((h) => [h.wodResult?.capped ? `${h.date}|1` : '', h.wodResult2?.capped ? `${h.date}|2` : '']).filter(Boolean));
  const groups = new Map<string, WodMark[]>();
  const add = (group: string, mark: WodMark) => groups.set(group, [...(groups.get(group) ?? []), mark]);
  for (const r of allLevelResults(profile as AthleteProfile, history)) {
    const name = wodTitleOfKey(r.key);
    // Fran es Fran venga de un WOD o de su test; los WODs generados se comparan solo consigo mismos.
    add(name === 'Fran' ? 'test:fran' : r.key, { date: r.date, name, scoreType: r.scoreType, value: r.value, capped: capped.has(`${r.date}|${r.part}`) });
  }
  for (const t of profile.levelTests ?? []) add(`test:${t.key}`, { date: t.date, name: TEST_NAME[t.key], scoreType: 'time', value: t.seconds, capped: false });

  const out: DayPr[] = [];
  for (const marks of groups.values()) {
    const lower = marks[0].scoreType === 'time';
    const better = (a: number, b: number) => (lower ? a < b : a > b);
    const byDay = new Map<string, WodMark>();
    for (const m of marks.filter((x) => x.scoreType === marks[0].scoreType)) {
      const seen = byDay.get(m.date);
      if (!seen || better(m.value, seen.value)) byDay.set(m.date, m);
    }
    let best: number | null = null;
    for (const m of [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))) {
      if (best !== null && better(m.value, best) && !m.capped) {
        const diff = Math.abs(m.value - best);
        const title = lower ? `${m.name} en ${clock(m.value)}` : m.scoreType === 'load' ? `${m.name}: ${num(m.value)} kg` : m.scoreType === 'reps' ? `${m.name}: ${Math.round(m.value)} reps` : `${m.name}: ${Math.floor(m.value)}+${Math.round((m.value % 1) * 100)}`;
        const gain = lower ? `${Math.round(diff)} s menos` : m.scoreType === 'load' ? `${num(diff)} kg más` : 'tu mejor marca';
        out.push({ date: m.date, type: 'wod', title, gain });
      }
      if (best === null || better(m.value, best)) best = m.value;
    }
  }
  return out;
}

/** Lo entrenado y las marcas batidas, de todo lo guardado hasta `todayIso`. */
export function buildYearData(profile: Source, history: SessionHistoryEntry[], workLog: WorkSetEntry[], todayIso: string): YearData {
  const dates = [
    ...history.map((h) => h.date),
    ...(profile.trainingDatesLog ?? []),
    ...(profile.workouts ?? []).map((w) => w.date),
    ...(profile.companionLog ?? []).filter((c) => c.outcome === 'hecha').map((c) => c.date),
    ...workLog.map((s) => s.date),
  ];
  const trained = new Set(dates.filter((d) => d <= todayIso));
  const prs = new Map<string, DayPr[]>();
  for (const pr of [...liftPrs(profile.prLog), ...wodPrs(profile, history)]) {
    if (pr.date > todayIso) continue;
    prs.set(pr.date, [...(prs.get(pr.date) ?? []), pr]);
  }
  return { trained, prs };
}

/** El lunes de la semana de una fecha, como número de semanas: dos semanas seguidas se diferencian en 1. */
const weekIndex = (iso: string) => Math.floor((Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 3) / 7);

/** La racha más larga del año: semanas seguidas con `min` días entrenados o más. */
export function bestWeekStreak(trained: Set<string>, year: number, min = 3): number {
  const perWeek = new Map<number, number>();
  for (const d of trained) if (d.startsWith(`${year}-`)) perWeek.set(weekIndex(d), (perWeek.get(weekIndex(d)) ?? 0) + 1);
  let best = 0;
  let run = 0;
  let last = Number.NaN;
  for (const week of [...perWeek.keys()].sort((a, b) => a - b)) {
    if ((perWeek.get(week) ?? 0) < min) continue;
    run = week === last + 1 ? run + 1 : 1;
    last = week;
    best = Math.max(best, run);
  }
  return best;
}

/** Qué se hizo un día sin marca, en pocas palabras: la mejor serie de cada bloque de barra, si hubo WOD y los entrenos añadidos. */
export function dayParts(profile: Source, history: SessionHistoryEntry[], workLog: WorkSetEntry[], iso: string, workoutName: (w: NonNullable<AthleteProfile['workouts']>[number]) => string): string[] {
  const parts: string[] = [];
  for (const block of ['strength', 'oly'] as const) {
    const top = workLog.filter((s) => s.date === iso && s.block === block && s.kg > 0 && s.quality !== 'fallada').sort((a, b) => b.kg - a.kg)[0];
    if (top) parts.push(`${getMovementById(top.movementId)?.name ?? top.movementId} ${num(top.kg)} kg`);
  }
  const entry = history.find((h) => h.date === iso);
  if (entry?.wodResult || (profile.wodLog ?? []).some((w) => w.date === iso) || (profile.levelLog ?? []).some((r) => r.date === iso)) parts.push('WOD');
  parts.push(...(profile.workouts ?? []).filter((w) => w.date === iso).map(workoutName));
  return parts;
}
