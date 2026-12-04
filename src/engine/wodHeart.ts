/**
 * EL PULSO DE UN WOD: lo que el cronómetro va leyendo de la pulsera mientras corre, resumido (media, máximo, tiempo por zonas y cuánto baja
 * en el minuto siguiente) y lo que ese pulso diría que has gastado. DE MOMENTO ES UNA PRUEBA: se enseña al lado de la cifra de RPE × minutos
 * y NO cambia la energía. Las proporciones son de partida, para ajustarlas con las semanas. Puro.
 */
import type { AthleteProfile, WodHeartRecord } from '../data/athlete/types';

/** Un cronómetro de menos de esto no se guarda: es una prueba o un arranque sin querer. */
export const MIN_SECONDS = 60;
/** Con señal en menos de esta parte del tiempo, el WOD se guarda pero no se calcula su gasto. */
export const MIN_COVERAGE = 0.8;
/** Un hueco de hasta estos segundos entre dos lecturas se rellena con la anterior (la pulsera no manda una por segundo exacto). */
export const FILL_GAP_SEC = 5;
/** El máximo «mantenido»: el pulso que se aguanta al menos estos segundos. Un pico suelto del sensor no cuenta. */
export const SUSTAINED_SEC = 10;
/** Sin año de nacimiento, el máximo de partida. */
export const DEFAULT_MAX_HR = 180;
export const DEFAULT_REST_HR = 60;
/** Desde qué parte del recorrido entre reposo y máximo empieza cada zona, de la 2 a la 5. */
export const ZONE_FROM = [0.6, 0.7, 0.8, 0.9] as const;
/** Minutos en zona × número de zona que valen un punto de energía. */
export const LOAD_PER_POINT = 7;
const REST_DAYS = 14;
const LOG_LIMIT = 120;

export const recordKey = (r: Pick<WodHeartRecord, 'date' | 'startedAt'>): string => `${r.date}|${r.startedAt}`;

/** El máximo estimado por la edad (208 − 0,7 × años); null sin año de nacimiento. */
export function maxHrByAge(birthYear: number | undefined, dateIso: string): number | null {
  if (!birthYear) return null;
  const age = Number(dateIso.slice(0, 4)) - birthYear;
  return age > 10 && age < 100 ? Math.round(208 - 0.7 * age) : null;
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : Math.round((sorted[half - 1] + sorted[half]) / 2);
};

export interface HeartReference {
  maxRef: number;
  rest: number;
}

/**
 * Con qué máximo y qué reposo se reparten las zonas: el máximo por la edad, o el más alto que ya hayas mantenido entrenando si lo supera; el
 * reposo, el de esa mañana o, sin él, la mediana de las dos últimas semanas.
 */
export function heartReference(profile: Pick<AthleteProfile, 'birthYear' | 'readinessLog' | 'hrvHistory' | 'wodHeartLog'>, dateIso: string): HeartReference {
  const seen = (profile.wodHeartLog ?? []).filter((r) => !r.deleted).map((r) => r.sustainedMax);
  const maxRef = Math.max(maxHrByAge(profile.birthYear, dateIso) ?? DEFAULT_MAX_HR, ...seen);
  const since = new Date(`${dateIso}T12:00:00`);
  since.setDate(since.getDate() - REST_DAYS);
  const from = since.toISOString().slice(0, 10);
  const measured = [...(profile.readinessLog ?? []), ...(profile.hrvHistory ?? [])].filter((e) => e.restingHr !== undefined && e.date >= from && e.date <= dateIso);
  const today = measured.find((e) => e.date === dateIso);
  const rest = today?.restingHr ?? (measured.length ? median(measured.map((e) => e.restingHr as number)) : DEFAULT_REST_HR);
  return { maxRef, rest };
}

/** La zona (1 a 5) de un pulso. */
export function zoneOf(bpm: number, { rest, maxRef }: HeartReference): number {
  const part = (bpm - rest) / Math.max(1, maxRef - rest);
  return 1 + ZONE_FROM.filter((from) => part >= from).length;
}

/** Las pulsaciones de cada zona (1 a 5); `from` null = desde el principio, `to` null = sin techo. */
export function zoneRanges({ rest, maxRef }: HeartReference): { from: number | null; to: number | null }[] {
  const starts = ZONE_FROM.map((part) => Math.ceil(rest + part * (maxRef - rest) - 1e-9));
  return [0, 1, 2, 3, 4].map((i) => ({ from: i === 0 ? null : starts[i - 1], to: i === 4 ? null : starts[i] - 1 }));
}

/** La zona (índice 0 a 4) en la que más tiempo se ha estado; con empate, la más alta. */
export const dominantZone = ({ zones }: Pick<WodHeartRecord, 'zones'>): number => zones.reduce((best, seconds, i) => (seconds >= zones[best] ? i : best), 0);

/** Anota la lectura del segundo `second` (0 = sin dato) y rellena el hueco corto que venga de la anterior. */
export function addSample(samples: number[], second: number, bpm: number): void {
  if (second < 0) return;
  let last = Math.min(samples.length, second) - 1;
  while (last >= 0 && !samples[last]) last -= 1;
  const fill = last >= 0 && second - last <= FILL_GAP_SEC ? samples[last] : 0;
  for (let i = samples.length; i < second; i++) samples[i] = 0;
  if (fill) for (let i = last + 1; i < second; i++) samples[i] = fill;
  samples[second] = bpm;
}

/** Cada cuántos segundos queda una cifra del pulso durante el WOD, y cuántas como mucho (una hora de reloj). */
export const DURING_STEP_SEC = 5;
export const DURING_MAX = 720;

/** Las lecturas segundo a segundo, resumidas en una cifra por cada 5 s (la media de las que hubo; 0 si ninguna). */
export function duringCurve(samples: number[], durationSec: number): number[] {
  const slots = Math.min(DURING_MAX, Math.ceil(durationSec / DURING_STEP_SEC));
  return Array.from({ length: slots }, (_, i) => {
    const read = samples.slice(i * DURING_STEP_SEC, Math.min(durationSec, (i + 1) * DURING_STEP_SEC)).filter((bpm) => bpm > 0);
    return read.length === 0 ? 0 : Math.round(read.reduce((sum, bpm) => sum + bpm, 0) / read.length);
  });
}

/** El resumen de un cronómetro; null si es demasiado corto o no llegó ninguna lectura. */
export function summarizeWod(
  run: { date: string; startedAt: number; samples: number[]; label?: string },
  durationSec: number,
  reference: HeartReference,
  now: number,
): WodHeartRecord | null {
  const read = run.samples.slice(0, durationSec).filter((bpm) => bpm > 0);
  if (durationSec < MIN_SECONDS || read.length === 0) return null;
  const sorted = [...read].sort((a, b) => b - a);
  const sustainedMax = sorted[Math.min(sorted.length, SUSTAINED_SEC) - 1];
  const used = { rest: reference.rest, maxRef: Math.max(reference.maxRef, sustainedMax) };
  const zones = [0, 0, 0, 0, 0];
  for (const bpm of read) zones[zoneOf(bpm, used) - 1] += 1;
  return {
    date: run.date,
    startedAt: run.startedAt,
    updatedAt: now,
    durationSec,
    coveredSec: read.length,
    avg: Math.round(read.reduce((sum, bpm) => sum + bpm, 0) / read.length),
    max: sorted[0],
    sustainedMax,
    zones,
    maxRef: used.maxRef,
    rest: used.rest,
    during: duringCurve(run.samples, durationSec),
    ...(run.label ? { label: run.label } : {}),
  };
}

export const coverageOf = (r: Pick<WodHeartRecord, 'coveredSec' | 'durationSec'>): number => (r.durationSec > 0 ? Math.min(1, r.coveredSec / r.durationSec) : 0);

/** Lo que el pulso diría que ha gastado ese WOD, en puntos de energía; null con poca señal. */
export function heartPoints(r: WodHeartRecord): number | null {
  if (coverageOf(r) < MIN_COVERAGE) return null;
  return Math.round(r.zones.reduce((sum, seconds, i) => sum + (seconds / 60) * (i + 1), 0) / LOAD_PER_POINT);
}

/** La hora de inicio de un cronómetro («18:32»); null si no es una hora real (un registro de prueba). */
export function heartClock(startedAt: number): string | null {
  if (!(startedAt > 1e12)) return null;
  const d = new Date(startedAt);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Los WOD con pulso de un día, en orden (sin los borrados). */
export const dayHeart = (log: WodHeartRecord[] | undefined, dateIso: string): WodHeartRecord[] =>
  (log ?? []).filter((r) => r.date === dateIso && !r.deleted).sort((a, b) => a.startedAt - b.startedAt);

/** El día de un vistazo: cuánto marcó el cronómetro y lo que diría el pulso (null si en alguno faltó señal). */
export function dayHeartSummary(records: WodHeartRecord[]): { minutes: number; points: number | null } | null {
  if (records.length === 0) return null;
  const points = records.map(heartPoints);
  return {
    minutes: Math.max(1, Math.round(records.reduce((sum, r) => sum + r.durationSec, 0) / 60)),
    points: points.some((p) => p === null) ? null : points.reduce<number>((sum, p) => sum + (p ?? 0), 0),
  };
}

/** Dos copias del registro en una: nada se borra, y de cada cronómetro queda la versión más reciente. */
export function mergeHeartLog(a: WodHeartRecord[] | undefined, b: WodHeartRecord[] | undefined): WodHeartRecord[] {
  const byKey = new Map<string, WodHeartRecord>();
  for (const r of [...(a ?? []), ...(b ?? [])]) {
    const prev = byKey.get(recordKey(r));
    if (!prev || r.updatedAt >= prev.updatedAt) byKey.set(recordKey(r), r);
  }
  return [...byKey.values()].sort((x, y) => x.date.localeCompare(y.date) || x.startedAt - y.startedAt).slice(-LOG_LIMIT);
}
