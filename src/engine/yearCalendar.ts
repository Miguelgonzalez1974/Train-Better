import type { AthleteProfile, DayRecord, DayRow, LevelResult, LevelTestKey, SessionHistoryEntry, WorkSetEntry } from '../data/athlete/types';
import { resolveMovementDisplayName } from '../data/movements';
import { buildDayRecord, mergeDayRecord, setsText } from './dayLog';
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

type DetailSource = Pick<AthleteProfile, 'dayLog' | 'sessionCache' | 'liftArchive' | 'wodArchive' | 'levelLog'>;

type Source = Pick<AthleteProfile, 'trainingDatesLog' | 'workouts' | 'companionLog' | 'prLog' | 'levelLog' | 'levelTests' | 'wodLog' | 'prs'>;

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
function valueText(r: LevelResult): string {
  if (r.scoreType === 'time') return clock(r.value);
  if (r.scoreType === 'rounds+reps') return `${Math.floor(r.value)}+${Math.round((r.value % 1) * 100)}`;
  return r.scoreType === 'reps' ? `${Math.round(r.value)} reps` : `${num(r.value)} kg`;
}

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

// «run5k» ya no se programa, pero un tiempo apuntado antes se sigue viendo con su nombre.
const TEST_NAME: Record<LevelTestKey | 'run5k', string> = { fran: 'Fran', row2k: 'Remo 2 km', row5k: 'Remo 5 km', run5k: 'Carrera 5 km' };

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

/**
 * El detalle de un día por apartados. Si la sesión sigue en el historial se rehace ahora (y se completa con lo archivado); si no, lo archivado; y de
 * los días anteriores a ese archivo, lo que guardan los registros del Escáner: qué levantaste y qué WOD fue. null si de ese día no queda nada.
 */
export function dayDetail(profile: DetailSource, history: SessionHistoryEntry[], workLog: WorkSetEntry[], iso: string): DayRecord | null {
  const archived = (profile.dayLog ?? []).find((d) => d.date === iso);
  const entry = history.find((h) => h.date === iso);
  if (entry) {
    const session = profile.sessionCache?.[iso] ?? null;
    return mergeDayRecord(archived, buildDayRecord(entry, session, workLog), Boolean(session));
  }
  if (archived) return archived;

  const rows: DayRow[] = [];
  for (const [block, part] of [['strength', 'fuerza'], ['oly', 'oly']] as const) {
    const sets = workLog.filter((s) => s.date === iso && s.block === block);
    const ids = [...new Set(sets.map((s) => s.movementId))];
    for (const id of ids) rows.push({ part, name: resolveMovementDisplayName(id), text: setsText(sets.filter((s) => s.movementId === id).sort((a, b) => a.setNumber - b.setNumber)) });
    for (const f of (profile.liftArchive ?? []).filter((x) => x.date === iso && x.block === block && !ids.includes(x.movementId))) {
      rows.push({ part, name: resolveMovementDisplayName(f.movementId), ...(f.topKg ? { text: `${num(f.topKg)} kg` } : {}) });
    }
  }
  for (const w of (profile.wodArchive ?? []).filter((x) => x.date === iso)) {
    const result = (profile.levelLog ?? []).find((r) => r.date === iso && r.part === w.part);
    const moves = w.movementIds.map((id) => resolveMovementDisplayName(id)).join(', ');
    const name = w.key ? wodTitleOfKey(w.key) : 'WOD';
    rows.push({ part: 'wod', name: name.length > 40 ? 'WOD' : name, ...(result ? { text: `${valueText(result)} · Rx` } : {}), ...(moves ? { sub: moves } : {}) });
  }
  return rows.length > 0 ? { date: iso, rows } : null;
}
