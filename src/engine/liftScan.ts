import type { AthleteProfile, LiftFact, PersonalRecords, SessionHistoryEntry } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { computeAthleteDiagnosis, type Tone } from './athleteDiagnosis';
import { addDaysIso } from './periodization';
import { OLY_ROOT_PR_MAP, STRENGTH_ROOT_PR_MAP } from './prResolution';
import { SCAN_PERIODS, type ScanPeriod } from './wodScan';

/**
 * El informe de fuerza del Escáner: qué barras suben, cuáles están paradas o bajan, cómo salen las series y en qué proporción cojeas.
 * Sale de los resúmenes diarios (`liftFacts`). El 1RM estimado viene de tus series, así que una semana ligera lo baja sin que hayas
 * perdido fuerza: por eso se compara lo mejor de cada tramo y hace falta caer un 5 % para decir que algo baja. Puro.
 */

type LiftKey = keyof PersonalRecords;

export const SCAN_LIFTS: { key: LiftKey; label: string }[] = [
  { key: 'backSquat', label: 'Back squat' },
  { key: 'frontSquat', label: 'Front squat' },
  { key: 'deadlift', label: 'Peso muerto' },
  { key: 'strictPress', label: 'Strict press' },
  { key: 'benchPress', label: 'Press banca' },
  { key: 'snatch', label: 'Snatch' },
  { key: 'clean', label: 'Clean' },
  { key: 'cleanAndJerk', label: 'Clean & jerk' },
];

const labelOf = (key: LiftKey) => SCAN_LIFTS.find((l) => l.key === key)!.label;
const rootOf = (movementId: string): LiftKey | undefined => STRENGTH_ROOT_PR_MAP[movementId] ?? OLY_ROOT_PR_MAP[movementId];

export type LiftGroup = 'squat' | 'hinge' | 'push' | 'snatch' | 'cj' | 'other';

const GROUPS: { id: LiftGroup; label: string; lifts: LiftKey[] }[] = [
  { id: 'squat', label: 'Sentadilla', lifts: ['backSquat', 'frontSquat'] },
  { id: 'hinge', label: 'P. muerto', lifts: ['deadlift'] },
  { id: 'push', label: 'Empuje', lifts: ['strictPress', 'benchPress'] },
  { id: 'snatch', label: 'Snatch', lifts: ['snatch'] },
  { id: 'cj', label: 'C&J', lifts: ['clean', 'cleanAndJerk'] },
  { id: 'other', label: 'Otros', lifts: [] },
];

function groupOf(movementId: string): LiftGroup {
  const pattern = getMovementById(movementId)?.pattern;
  if (pattern === 'squat') return 'squat';
  if (pattern === 'hinge') return 'hinge';
  if (pattern === 'horizontalPush' || pattern === 'verticalPush') return movementId.includes('jerk') ? 'cj' : 'push';
  if (pattern === 'olyLift') return /clean|jerk/.test(movementId) ? 'cj' : 'snatch';
  return 'other';
}

export type LiftVerdict = 'sube' | 'parado' | 'baja' | 'faltan';

/** Días con 1RM estimado (o test) que hacen falta para opinar de una barra. */
export const LIFT_MIN_DAYS = 3;
const RISE = 1.01;
const DROP = 0.95;
const RECENT_DAYS = 35;
/** Series anotadas que hacen falta en el periodo anterior para compararlo. */
const MIN_PREVIOUS_SETS = 10;
/** Por encima de esta parte de series justas o falladas, las series «se rompen». */
const BROKEN_SHARE = 0.25;

export interface LiftPoint {
  date: string;
  kg: number;
  test?: boolean;
}

export interface SetQualityCount {
  clean: number;
  justas: number;
  falladas: number;
  /** Series anotadas como salieron (las tres anteriores). */
  annotated: number;
  /** Dadas por buenas «como estaba previsto»: no entran. */
  planned: number;
}

export interface LiftRow {
  key: LiftKey;
  label: string;
  verdict: LiftVerdict;
  /** Días con datos que faltan para opinar. */
  missing: number;
  /** El mejor 1RM estimado del último tramo (o el último que haya). */
  current: number | null;
  /** Frente al tramo anterior, kg. */
  delta: number | null;
  /** Los 1RM estimados del periodo, del más antiguo al más reciente. */
  spark: number[];
  /** Semanas desde la última vez que subió; solo si está parado o baja. */
  weeksFlat: number | null;
}

export interface BalanceRow {
  id: string;
  label: string;
  /** La proporción entre tus marcas («0,72»). */
  value: string;
  /** Frente a lo esperable: 1 = en su sitio. */
  ratio: number;
  tone: Tone;
  /** Kilos que te faltan en el primer levantamiento para ir a la par; 0 si no cojea. */
  missingKg: number;
  lift: string;
}

export interface LiftScan {
  sessions: number;
  sets: number;
  records: number;
  tests: number;
  since: string | null;
  quality: SetQualityCount & { pct: number | null; delta: number | null };
  groups: { id: LiftGroup; label: string; sets: number; share: number; verdict: LiftVerdict; lift: LiftKey | null }[];
  lifts: LiftRow[];
  stalled: { key: LiftKey; title: string } | null;
  balance: BalanceRow[];
}

const days = (period: ScanPeriod) => SCAN_PERIODS.find((p) => p.id === period)!.days;
const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000);
const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
const half = (kg: number) => Math.round(kg * 2) / 2;

function inPeriod<T extends { date: string }>(items: T[], todayIso: string, period: ScanPeriod): T[] {
  const from = addDaysIso(todayIso, -days(period));
  return items.filter((i) => i.date > from && i.date <= todayIso);
}

function pointsOf(facts: LiftFact[], key: LiftKey): LiftPoint[] {
  const out: LiftPoint[] = [];
  for (const f of facts) {
    if (rootOf(f.movementId) !== key) continue;
    const kg = Math.max(f.est ?? 0, f.test ?? 0);
    if (kg > 0) out.push({ date: f.date, kg, ...(f.test && f.test >= kg ? { test: true } : {}) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function qualityOf(facts: LiftFact[]): SetQualityCount {
  let justas = 0;
  let falladas = 0;
  let planned = 0;
  let sets = 0;
  for (const f of facts) {
    sets += f.sets;
    justas += f.justas ?? 0;
    falladas += f.falladas ?? 0;
    planned += f.planned ?? 0;
  }
  const annotated = sets - planned;
  return { clean: annotated - justas - falladas, justas, falladas, annotated, planned };
}

const recentCut = (todayIso: string, period: ScanPeriod) => addDaysIso(todayIso, -Math.min(RECENT_DAYS, Math.floor(days(period) / 2)));

function rowOf(facts: LiftFact[], key: LiftKey, todayIso: string, period: ScanPeriod): LiftRow {
  const all = pointsOf(facts, key).filter((p) => p.date <= todayIso);
  const points = inPeriod(all, todayIso, period);
  const base = { key, label: labelOf(key), spark: points.map((p) => p.kg) };
  const unknown = (missing: number): LiftRow => ({ ...base, verdict: 'faltan', missing, current: all.length > 0 ? all[all.length - 1].kg : null, delta: null, weeksFlat: null });
  if (points.length < LIFT_MIN_DAYS) return unknown(LIFT_MIN_DAYS - points.length);
  const cut = recentCut(todayIso, period);
  let recent = points.filter((p) => p.date > cut);
  let prior = points.filter((p) => p.date <= cut);
  // Sin nada reciente no se sabe cómo está ahora.
  if (recent.length === 0) return unknown(1);
  if (prior.length === 0) {
    prior = points.slice(0, Math.floor(points.length / 2));
    recent = points.slice(prior.length);
  }
  const now = Math.max(...recent.map((p) => p.kg));
  const then = Math.max(...prior.map((p) => p.kg));
  const verdict: LiftVerdict = now >= then * RISE ? 'sube' : now <= then * DROP ? 'baja' : 'parado';
  let best = 0;
  let rose = all[0].date;
  for (const p of all) {
    if (p.kg >= best * RISE) rose = p.date;
    best = Math.max(best, p.kg);
  }
  return { ...base, verdict, missing: 0, current: now, delta: half(now - then), weeksFlat: verdict === 'sube' ? null : Math.floor(daysBetween(rose, todayIso) / 7) };
}

const hasData = (facts: LiftFact[], key: LiftKey, todayIso: string, period: ScanPeriod) => inPeriod(facts, todayIso, period).some((f) => rootOf(f.movementId) === key);

function stalledOf(rows: LiftRow[]): LiftScan['stalled'] {
  const falling = rows.filter((r) => r.verdict === 'baja').sort((a, b) => a.delta! / a.current! - b.delta! / b.current!)[0];
  if (falling) return { key: falling.key, title: `${falling.label}: va a la baja` };
  const flat = rows.filter((r) => r.verdict === 'parado').sort((a, b) => b.weeksFlat! - a.weeksFlat!)[0];
  if (!flat) return null;
  return { key: flat.key, title: flat.weeksFlat! >= 2 ? `${flat.label}: ${flat.weeksFlat} semanas sin subir` : `${flat.label}: no sube` };
}

const BALANCE: Record<string, { label: string; num: LiftKey; den: LiftKey }> = {
  snatch: { label: 'Snatch / clean & jerk', num: 'snatch', den: 'cleanAndJerk' },
  jerk: { label: 'Clean & jerk / clean', num: 'cleanAndJerk', den: 'clean' },
  clean: { label: 'Clean / sentadilla', num: 'clean', den: 'backSquat' },
  deadlift: { label: 'Peso muerto / sentadilla', num: 'deadlift', den: 'backSquat' },
  benchPress: { label: 'Press banca / sentadilla', num: 'benchPress', den: 'backSquat' },
  strictPress: { label: 'Strict press / sentadilla', num: 'strictPress', den: 'backSquat' },
};

/** Las proporciones entre tus marcas de ahora (las mismas del diagnóstico), de la que más cojea a la que menos. */
function balanceOf(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): BalanceRow[] {
  const { areas } = computeAthleteDiagnosis({ profile, history, today: new Date(`${todayIso}T12:00:00`) });
  return areas
    .filter((a) => a.key === 'fuerza' || a.key === 'halterofilia')
    .flatMap((a) => a.rows)
    .filter((r) => r.ratio !== null && BALANCE[r.id])
    .map((r): BalanceRow => {
      const b = BALANCE[r.id];
      const value = profile.prs[b.num] / profile.prs[b.den];
      return {
        id: r.id,
        label: b.label,
        value: value.toFixed(2).replace('.', ','),
        ratio: r.ratio!,
        tone: r.tone,
        missingKg: r.tone === 'good' ? 0 : Math.round(profile.prs[b.num] / r.ratio! - profile.prs[b.num]),
        lift: labelOf(b.num).toLowerCase(),
      };
    })
    .sort((a, b) => a.ratio - b.ratio);
}

function recordsIn(profile: AthleteProfile, todayIso: string, period: ScanPeriod): number {
  const lifts = new Set<string>(SCAN_LIFTS.map((l) => l.key));
  const log = [...(profile.prLog ?? [])].filter((l) => lifts.has(l.key) && l.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const best: Record<string, number> = {};
  const records: { date: string }[] = [];
  for (const l of log) {
    if (best[l.key] !== undefined && l.kg > best[l.key]) records.push({ date: l.date });
    best[l.key] = Math.max(best[l.key] ?? 0, l.kg);
  }
  return inPeriod(records, todayIso, period).length;
}

export function buildLiftScan(facts: LiftFact[], profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string, period: ScanPeriod): LiftScan {
  const list = inPeriod(facts, todayIso, period);
  const lifts = SCAN_LIFTS.filter((l) => hasData(facts, l.key, todayIso, period)).map((l) => rowOf(facts, l.key, todayIso, period));
  const sets = list.reduce((s, f) => s + f.sets, 0);

  const quality = qualityOf(list);
  const pctOf = (q: SetQualityCount) => (q.annotated > 0 ? Math.round((100 * q.clean) / q.annotated) : null);
  const from = addDaysIso(todayIso, -days(period));
  const previousFrom = addDaysIso(todayIso, -2 * days(period));
  const previous = qualityOf(facts.filter((f) => f.date > previousFrom && f.date <= from));
  const pct = pctOf(quality);

  const groups = GROUPS.map((g) => {
    const count = list.filter((f) => groupOf(f.movementId) === g.id).reduce((s, f) => s + f.sets, 0);
    const mine = lifts.filter((r) => g.lifts.includes(r.key));
    const worst = (['baja', 'parado', 'sube'] as const).map((v) => mine.find((r) => r.verdict === v)).find(Boolean) ?? mine[0];
    return { id: g.id, label: g.label, sets: count, share: sets > 0 ? Math.round((100 * count) / sets) : 0, verdict: worst?.verdict ?? ('faltan' as const), lift: worst?.key ?? null };
  }).filter((g) => g.sets > 0);

  return {
    sessions: new Set(list.map((f) => f.date)).size,
    sets,
    records: recordsIn(profile, todayIso, period),
    tests: list.filter((f) => f.test).length,
    since: facts.length > 0 ? facts.reduce((min, f) => (f.date < min ? f.date : min), facts[0].date) : null,
    quality: { ...quality, pct, delta: pct !== null && previous.annotated >= MIN_PREVIOUS_SETS ? pct - pctOf(previous)! : null },
    groups,
    lifts,
    stalled: stalledOf(lifts),
    balance: balanceOf(profile, history, todayIso),
  };
}

export interface LiftDay {
  date: string;
  text: string;
  rpe: number | null;
  tag: string;
  tone: 'bad' | 'warn' | 'none';
}

export interface LiftDetail extends LiftRow {
  /** Días en que salió en el periodo. */
  days: number;
  points: LiftPoint[];
  record: number | null;
  top: { kg: number; reps: number | null } | null;
  /** RPE medio de la serie pesada en el último tramo y antes. */
  rpe: { recent: number; before: number | null } | null;
  quality: SetQualityCount;
  advice: string | null;
  recent: LiftDay[];
}

function adviceOf(row: LiftRow, quality: SetQualityCount, rpe: LiftDetail['rpe']): string | null {
  if (row.verdict === 'faltan') return null;
  const broken = quality.annotated >= 4 && (quality.justas + quality.falladas) / quality.annotated >= BROKEN_SHARE;
  const harder = rpe !== null && rpe.before !== null && rpe.recent >= rpe.before + 0.4;
  if (row.verdict === 'sube') {
    return broken ? 'Sube, pero con muchas series justas o falladas: consolida este peso antes del siguiente salto.' : 'Va bien: sigue igual.';
  }
  if (row.verdict === 'baja') {
    return broken
      ? 'Va a la baja y con series que se te rompen: una semana con un 10 % menos y reconstruye con series limpias.'
      : 'Va a la baja. Si vienes de semanas ligeras es normal; si no, mira sueño y volumen antes de apretar.';
  }
  if (harder) return 'Mismos kilos y cada vez más duros: una semana algo más ligera y después vuelve con series cortas.';
  if (broken) return 'Se te rompen las series: baja un 5 % y busca que salgan limpias antes de volver a subir.';
  if (rpe !== null && rpe.recent <= 7.5) return 'Las series te salen cómodas y no sube: prueba a cargar 2,5 kg más en la serie pesada.';
  return 'Lleva tiempo igual: cambia el estímulo, con series más cortas y pesadas o una variante con pausa.';
}

function dayOf(f: LiftFact): LiftDay {
  const text = f.sets === 0 ? `Test: ${f.test} kg` : `${f.sets} ${f.sets === 1 ? 'serie' : 'series'}${f.topKg ? ` · la mayor ${f.topKg.toLocaleString('es')} kg${f.topReps ? ` × ${f.topReps}` : ''}` : ''}`;
  const falladas = f.falladas ?? 0;
  const justas = f.justas ?? 0;
  const tag: Pick<LiftDay, 'tag' | 'tone'> =
    falladas > 0
      ? { tag: `${falladas} ${falladas === 1 ? 'fallada' : 'falladas'}`, tone: 'bad' }
      : justas > 0
        ? { tag: `${justas} ${justas === 1 ? 'justa' : 'justas'}`, tone: 'warn' }
        : { tag: f.sets === 0 ? 'test' : f.planned === f.sets ? 'según lo previsto' : 'limpio', tone: 'none' };
  return { date: f.date, text, rpe: f.rpe ?? null, ...tag };
}

export function liftScanDetail(facts: LiftFact[], profile: AthleteProfile, todayIso: string, period: ScanPeriod, key: string): LiftDetail | null {
  const lift = SCAN_LIFTS.find((l) => l.key === key);
  if (!lift || !hasData(facts, lift.key, todayIso, period)) return null;
  const mine = inPeriod(facts.filter((f) => rootOf(f.movementId) === lift.key), todayIso, period).sort((a, b) => a.date.localeCompare(b.date));
  const row = rowOf(facts, lift.key, todayIso, period);
  const quality = qualityOf(mine);
  const cut = recentCut(todayIso, period);
  const rpes = (list: LiftFact[]) => list.map((f) => f.rpe).filter((r): r is number => r !== undefined);
  const recentRpe = rpes(mine.filter((f) => f.date > cut));
  const beforeRpe = rpes(mine.filter((f) => f.date <= cut));
  const round1 = (x: number) => Math.round(x * 10) / 10;
  const rpe = recentRpe.length > 0 ? { recent: round1(mean(recentRpe)), before: beforeRpe.length > 0 ? round1(mean(beforeRpe)) : null } : null;
  const top = mine.reduce<LiftDetail['top']>((best, f) => (f.topKg && (!best || f.topKg > best.kg) ? { kg: f.topKg, reps: f.topReps ?? null } : best), null);
  const record = profile.prs[lift.key] > 0 ? profile.prs[lift.key] : null;
  return {
    ...row,
    days: mine.length,
    points: inPeriod(pointsOf(facts, lift.key), todayIso, period),
    record,
    top,
    rpe,
    quality,
    advice: adviceOf(row, quality, rpe),
    recent: [...mine].reverse().slice(0, 4).map(dayOf),
  };
}
