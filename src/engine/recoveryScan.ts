import type { AthleteProfile, ReadinessCheck, SessionHistoryEntry, SoreZoneId } from '../data/athlete/types';
import { recoveryTrend, type RecoveryTrend } from './recoveryTrend';
import { companionTrainedDates } from './companionLoad';
import { isShortNight, SHORT_NIGHT_HOURS } from './energy';
import { recoveryAverage, recoveryBand, recoveryVsAverage, type RecoveryBand } from './heartRecovery';
import { computeHrvStatus, hrvLogWith, sameSource, type HrvStatus } from './hrv';
import { SORE_ZONE_LABEL } from './morningCheckIn';
import { addDaysIso } from './periodization';
import { readinessAxisScores } from './readiness';
import { readinessAt } from './readinessAt';
import { computeReadinessLearning, LEARNED_LOW_DELTA, type ReadinessLearning } from './readinessLearning';
import { HIGH_FROM, LOW_UNTIL } from './readinessScore';
import { RECOVERY_AXIS_LABEL, type RecoveryAxisKey } from './recovery';
import { SCAN_PERIODS, type ScanPeriod } from './wodScan';

/**
 * El informe de recuperación del Escáner: con cuánta preparación llegas, qué es lo que más te resta, qué dicen tu pulso y tu HRV, cómo bajas
 * el pulso tras los WOD y cuánto descansas. El índice es la media de tu preparación (la misma cifra del Dashboard, ver `readinessAt`) en los
 * días que contestaste el check-in: un día sin check-in no se inventa. Solo informa: no cambia nada de lo que programa el coach. Puro.
 */

/** Con menos check-ins en el periodo no hay índice. */
export const REC_MIN_DAYS = 3;
/** Un factor en contra se señala desde esta parte de los check-ins (y al menos `REC_FACTOR_MIN` días). */
export const REC_FACTOR_SHARE = 0.3;
export const REC_FACTOR_MIN = 3;
/** Las noches cortas, desde esta parte de las noches con horas apuntadas (y al menos 2). */
export const REC_SHORT_SHARE = 0.25;
/** El pulso en reposo de la semana tantas ppm por encima del de antes ya se señala. */
export const REC_PULSE_UP = 5;
const REC_PULSE_MIN = 3;
const PULSE_BEFORE_DAYS = 28;
const DROPS_SHOWN = 8;

export type RecZone = 'alta' | 'media' | 'baja';
export const recZone = (value: number): RecZone => (value >= HIGH_FROM ? 'alta' : value <= LOW_UNTIL ? 'baja' : 'media');

export interface RecoveryDay {
  date: string;
  /** Tu preparación de esa mañana; null si aún no había datos para darla. */
  total: number | null;
  check: ReadinessCheck;
}

/** Los días con check-in hasta hoy, cada uno con su preparación. Es lo caro del informe: se calcula una vez y vale para los tres periodos. */
export function recoveryDays(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): RecoveryDay[] {
  return (profile.readinessLog ?? [])
    .filter((c) => c.date <= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((check) => ({ date: check.date, total: readinessAt(profile, history, new Date(`${check.date}T12:00:00`)).total, check }));
}

export interface RecBucket {
  key: string;
  /** Cómo se lee: «3 nov», «semana del 3 nov», «nov». */
  label: string;
  value: number | null;
  zone: RecZone | null;
}

export interface RecFactor {
  key: RecoveryAxisKey;
  label: string;
  /** Días a favor, ni fu ni fa y en contra. */
  good: number;
  mid: number;
  bad: number;
  of: number;
}

export type FindingKey = 'hrv' | 'pulso' | 'noches' | RecoveryAxisKey;

export interface RecFinding {
  key: FindingKey;
  tone: 'bad' | 'warn';
  text: string;
  /** Qué haría; es solo un consejo. */
  advice: string;
}

export interface RecoveryScan {
  /** Check-ins del periodo y desde cuándo hay alguno guardado. */
  checkins: number;
  since: string | null;
  high: number;
  mid: number;
  low: number;
  shortNights: number;
  index: { value: number; zone: RecZone; n: number; previous: number | null; delta: number | null } | null;
  buckets: RecBucket[];
  factors: RecFactor[];
  /** `nights`: una por cada noche con horas apuntadas, de la más antigua a la última; true = corta. */
  sleep: { avgHours: number | null; known: number; short: number; nights: boolean[] };
  sore: { id: SoreZoneId; label: string; days: number; strong: number }[];
  /** Lo que te está restando, de lo que más pesa a lo que menos. */
  findings: RecFinding[];
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const avgTotal = (days: RecoveryDay[]) => {
  const values = days.map((d) => d.total).filter((v): v is number => v !== null);
  return values.length < REC_MIN_DAYS ? null : { value: Math.round(mean(values)), n: values.length };
};

const periodDays = (period: ScanPeriod) => SCAN_PERIODS.find((p) => p.id === period)!.days;
const SHORT = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const MONTH = new Intl.DateTimeFormat('es', { month: 'short' });
const noon = (iso: string) => new Date(`${iso}T12:00:00`);
const dayLabel = (iso: string) => SHORT.format(noon(iso)).replace('.', '');

function bucketsFor(days: RecoveryDay[], todayIso: string, period: ScanPeriod): RecBucket[] {
  const make = (key: string, label: string, inside: (date: string) => boolean): RecBucket => {
    const values = days.filter((d) => d.total !== null && inside(d.date)).map((d) => d.total as number);
    const value = values.length === 0 ? null : Math.round(mean(values));
    return { key, label, value, zone: value === null ? null : recZone(value) };
  };
  if (period === '4s') {
    return Array.from({ length: 28 }, (_, i) => {
      const date = addDaysIso(todayIso, i - 27);
      return make(date, dayLabel(date), (d) => d === date);
    });
  }
  if (period === '3m') {
    return Array.from({ length: 13 }, (_, i) => {
      const to = addDaysIso(todayIso, (i - 12) * 7);
      const from = addDaysIso(to, -6);
      return make(from, `semana del ${dayLabel(from)}`, (d) => d >= from && d <= to);
    });
  }
  const today = noon(todayIso);
  return Array.from({ length: 12 }, (_, i) => {
    const month = new Date(today.getFullYear(), today.getMonth() - (11 - i), 15);
    const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
    return make(key, MONTH.format(month).replace('.', ''), (d) => d.startsWith(key) && d <= todayIso);
  });
}

const FACTOR_TEXT: Record<RecoveryAxisKey, { text: string; advice: string }> = {
  sleep: { text: 'Duermes mal', advice: 'Cuida la hora de acostarte antes que la carga: la misma hora cada noche y la habitación fresca y a oscuras.' },
  soreness: { text: 'Llegas con agujetas altas', advice: 'Mete la movilidad de esa zona en los descansos y evita repetir el mismo patrón fuerte dos días seguidos.' },
  stress: { text: 'Llegas con estrés alto', advice: 'Los días así, cumple la sesión sin buscar marcas: el estrés de fuera también gasta recuperación.' },
  motivation: { text: 'Llegas con pocas ganas', advice: 'Si son varios días seguidos, suele ser cansancio acumulado: un día suave o de descanso lo arregla antes que apretar.' },
};

function factorsFor(days: RecoveryDay[]): RecFactor[] {
  return (['sleep', 'soreness', 'stress', 'motivation'] as RecoveryAxisKey[]).map((key) => {
    const scores = days.map((d) => readinessAxisScores(d.check)[key]);
    return {
      key,
      label: RECOVERY_AXIS_LABEL[key],
      good: scores.filter((s) => s > 0).length,
      mid: scores.filter((s) => s === 0).length,
      bad: scores.filter((s) => s < 0).length,
      of: scores.length,
    };
  });
}

function soreFor(days: RecoveryDay[]): RecoveryScan['sore'] {
  const count = new Map<SoreZoneId, { days: number; strong: number }>();
  for (const d of days) {
    for (const [id, level] of Object.entries(d.check.soreZones ?? {}) as [SoreZoneId, number][]) {
      const at = count.get(id) ?? { days: 0, strong: 0 };
      count.set(id, { days: at.days + 1, strong: at.strong + (level === 2 ? 1 : 0) });
    }
  }
  return [...count]
    .map(([id, c]) => ({ id, label: SORE_ZONE_LABEL[id] ?? id, ...c }))
    .sort((a, b) => b.days - a.days || b.strong - a.strong)
    .slice(0, 3);
}

function findingsFor(body: RecoveryBody, factors: RecFactor[], sleep: RecoveryScan['sleep'], sore: RecoveryScan['sore']): RecFinding[] {
  const out: RecFinding[] = [];
  if (body.hrv.state === 'listo' && !body.hrv.provisional && body.hrv.week?.vs === 'bajo') {
    out.push({ key: 'hrv', tone: 'bad', text: 'Tu HRV de esta semana está por debajo de tu rango', advice: 'Estos días no persigas marcas: baja la intensidad o mete un día suave hasta que vuelva.' });
  }
  const pulse = body.pulse;
  if (pulse && pulse.before !== null && pulse.week - pulse.before >= REC_PULSE_UP) {
    out.push({ key: 'pulso', tone: 'bad', text: `Tu pulso en reposo va ${pulse.week - pulse.before} ppm por encima de lo tuyo`, advice: 'Suele avisar de cansancio, poca agua o que estás incubando algo: afloja un día y vigílalo.' });
  }
  if (sleep.short >= 2 && sleep.short / sleep.known >= REC_SHORT_SHARE) {
    out.push({
      key: 'noches',
      tone: sleep.short / sleep.known >= 0.5 ? 'bad' : 'warn',
      text: `${sleep.short} de ${sleep.known} noches por debajo de ${SHORT_NIGHT_HOURS} h`,
      advice: 'Adelantar la cama media hora te dará más que cualquier ajuste de carga. Tras una noche corta, deja las marcas para otro día.',
    });
  }
  const adverse = factors
    .filter((f) => f.bad >= REC_FACTOR_MIN && f.bad / f.of >= REC_FACTOR_SHARE)
    // Si ya se señalan las noches cortas, el sueño no se repite.
    .filter((f) => !(f.key === 'sleep' && out.some((o) => o.key === 'noches')))
    .sort((a, b) => b.bad / b.of - a.bad / a.of);
  for (const f of adverse) {
    const zone = f.key === 'soreness' && sore.length > 0 ? ` (sobre todo ${sore[0].label.toLowerCase()})` : '';
    out.push({ key: f.key, tone: f.bad / f.of >= 0.5 ? 'bad' : 'warn', text: `${FACTOR_TEXT[f.key].text} ${f.bad} de ${f.of} días${zone}`, advice: FACTOR_TEXT[f.key].advice });
  }
  return out;
}

export function buildRecoveryScan(days: RecoveryDay[], body: RecoveryBody, todayIso: string, period: ScanPeriod): RecoveryScan {
  const length = periodDays(period);
  const from = addDaysIso(todayIso, -(length - 1));
  const inside = days.filter((d) => d.date >= from && d.date <= todayIso);
  const previousFrom = addDaysIso(from, -length);
  const before = avgTotal(days.filter((d) => d.date >= previousFrom && d.date < from));
  const now = avgTotal(inside);
  const hours = inside.map((d) => d.check.sleepHours).filter((h): h is number => h !== undefined);
  const sleep = {
    avgHours: hours.length === 0 ? null : Math.round(mean(hours) * 10) / 10,
    known: hours.length,
    short: inside.filter((d) => isShortNight(d.check)).length,
    nights: inside.filter((d) => d.check.sleepHours !== undefined).map((d) => isShortNight(d.check)),
  };
  const factors = factorsFor(inside);
  const sore = soreFor(inside);
  const zones = inside.filter((d) => d.total !== null).map((d) => recZone(d.total as number));
  return {
    checkins: inside.length,
    since: days[0]?.date ?? null,
    high: zones.filter((z) => z === 'alta').length,
    mid: zones.filter((z) => z === 'media').length,
    low: zones.filter((z) => z === 'baja').length,
    shortNights: sleep.short,
    index: now ? { ...now, zone: recZone(now.value), previous: before?.value ?? null, delta: before ? now.value - before.value : null } : null,
    buckets: bucketsFor(days, todayIso, period),
    factors,
    sleep,
    sore,
    findings: findingsFor(body, factors, sleep, sore),
  };
}

export interface RecDrop {
  startedAt: number;
  date: string;
  label: string | null;
  drop: number;
  band: RecoveryBand;
}

export interface RecoveryBody {
  hrv: HrvStatus;
  /** Pulso en reposo: media de los últimos 7 días y la de las 4 semanas anteriores; null con menos de 3 lecturas esta semana. */
  pulse: { week: number; before: number | null } | null;
  /** La bajada de pulso en el minuto siguiente a los WOD del periodo; null sin ninguna medida. */
  wod: { drops: RecDrop[]; avg: number; band: RecoveryBand; total: number; vsUsual: string | null } | null;
  /** Si las últimas bajadas van por debajo (o por encima) de tu media de antes; solo informa. Null sin suficientes medidas. */
  trend: RecoveryTrend | null;
}

export function recoveryBody(profile: AthleteProfile, todayIso: string, period: ScanPeriod): RecoveryBody {
  const log = hrvLogWith(profile.readinessLog, profile.hrvHistory);
  const readings = sameSource(log ?? [], todayIso).filter((c) => c.restingHr !== undefined && c.date <= todayIso);
  const weekFrom = addDaysIso(todayIso, -6);
  const beforeFrom = addDaysIso(weekFrom, -PULSE_BEFORE_DAYS);
  const week = readings.filter((c) => c.date >= weekFrom).map((c) => c.restingHr as number);
  const before = readings.filter((c) => c.date >= beforeFrom && c.date < weekFrom).map((c) => c.restingHr as number);
  const pulse = week.length < REC_PULSE_MIN ? null : { week: Math.round(mean(week)), before: before.length < REC_PULSE_MIN ? null : Math.round(mean(before)) };

  const from = addDaysIso(todayIso, -(periodDays(period) - 1));
  const measured = (profile.wodHeartLog ?? [])
    .filter((r) => !r.deleted && r.recovery !== undefined && r.date >= from && r.date <= todayIso)
    .sort((a, b) => a.startedAt - b.startedAt);
  let wod: RecoveryBody['wod'] = null;
  if (measured.length > 0) {
    const avg = Math.round(mean(measured.map((r) => r.recovery as number)));
    const last = measured[measured.length - 1];
    wod = {
      drops: measured.slice(-DROPS_SHOWN).map((r) => ({ startedAt: r.startedAt, date: r.date, label: r.label ?? null, drop: r.recovery as number, band: recoveryBand(r.recovery as number) })),
      avg,
      band: recoveryBand(avg),
      total: measured.length,
      vsUsual: recoveryVsAverage(last.recovery as number, recoveryAverage(profile.wodHeartLog, last)),
    };
  }
  return { hrv: computeHrvStatus(log, todayIso), pulse, wod, trend: recoveryTrend(profile.wodHeartLog, todayIso) };
}

export interface RecoveryRest {
  /** Días entrenados en el periodo y media por semana (desde que hay datos). */
  trained: number;
  perWeek: number | null;
  /** La racha más larga de días seguidos entrenando, y la que llevas ahora (hasta hoy o ayer). */
  longest: number;
  current: number;
  /** Días marcados como descanso elegido. */
  chosen: number;
}

export function recoveryRest(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string, period: ScanPeriod): RecoveryRest {
  const length = periodDays(period);
  const from = addDaysIso(todayIso, -(length - 1));
  const all = [...new Set([...history.map((h) => h.date), ...(profile.trainingDatesLog ?? []), ...companionTrainedDates(profile)])].filter((d) => d <= todayIso).sort();
  const inside = all.filter((d) => d >= from);
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of inside) {
    run = previous !== null && addDaysIso(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  const alive = previous !== null && previous >= addDaysIso(todayIso, -1);
  // La media por semana no cuenta el tiempo anterior a tu primer entreno guardado.
  const first = all[0] && all[0] > from ? all[0] : from;
  const span = Math.round((noon(todayIso).getTime() - noon(first).getTime()) / 86400000) + 1;
  return {
    trained: inside.length,
    perWeek: inside.length === 0 || span < 14 ? null : Math.round((inside.length / span) * 70) / 10,
    longest,
    current: alive ? run : 0,
    chosen: new Set((profile.restDates ?? []).filter((d) => d >= from && d <= todayIso)).size,
  };
}

export interface RecoveryLearned {
  ready: boolean;
  pairs: number;
  needed: number;
  /** Los factores que de verdad te suben el esfuerzo. */
  lines: { key: string; label: string; condition: string; delta: number; nBad: number; nOk: number }[];
}

/** Lo aprendido de ti (ver `engine/readinessLearning.ts`), solo lo que pasa de «apenas te afecta». Es una coincidencia, no una causa. */
export function recoveryLearned(learning: ReadinessLearning): RecoveryLearned {
  return {
    ready: learning.ready,
    pairs: learning.pairs,
    needed: learning.needed,
    lines: learning.insights
      .filter((i) => i.delta > LEARNED_LOW_DELTA)
      .slice(0, 3)
      .map((i) => ({ key: i.key, label: i.label, condition: i.condition, delta: i.delta, nBad: i.nBad, nOk: i.nOk })),
  };
}

export const recoveryLearningOf = (profile: AthleteProfile, history: SessionHistoryEntry[]) => recoveryLearned(computeReadinessLearning(profile.readinessLog, history));
