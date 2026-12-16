import { HR_MAX, HR_MIN, HRV_MAX_RMSSD, HRV_MIN_RMSSD } from '../engine/hrv';
import type { StrapNight } from '../engine/strapNights';
import type { StrapActivity, StrapDay } from '../engine/strapDay';

/**
 * Las noches de la pulsera a través de Intervals.icu (la pulsera sincroniza con Zepp y Zepp con Intervals). Solo se LEE. La clave se guarda
 * únicamente en este dispositivo (no viaja con tus datos) y solo se envía a intervals.icu.
 */
export interface IntervalsCredentials {
  athleteId: string;
  apiKey: string;
}

/** `clave`: Intervals no acepta el ID o la clave; `red`: no se ha podido hablar con él. */
export type IntervalsProblem = 'clave' | 'red';

export class IntervalsError extends Error {
  problem: IntervalsProblem;
  constructor(problem: IntervalsProblem) {
    super(`Intervals: ${problem}`);
    this.problem = problem;
  }
}

const STORAGE_KEY = 'train-better:intervals';
/** El atleta desconectó la pulsera a propósito (o pidió no avisar): no se le recuerda. Cerrar sesión no la pone. */
const MUTED_KEY = 'train-better:intervals-off';
const TIMEOUT_MS = 15_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const deviceStore = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function loadIntervals(store: Store | null = deviceStore()): IntervalsCredentials | null {
  try {
    const raw = store?.getItem(STORAGE_KEY);
    const value = raw ? (JSON.parse(raw) as Partial<IntervalsCredentials>) : null;
    return value?.athleteId && value.apiKey ? { athleteId: value.athleteId, apiKey: value.apiKey } : null;
  } catch {
    return null;
  }
}

export function saveIntervals(credentials: IntervalsCredentials, store: Store | null = deviceStore()): void {
  store?.setItem(STORAGE_KEY, JSON.stringify(credentials));
  store?.removeItem(MUTED_KEY);
}

export function clearIntervals(store: Store | null = deviceStore()): void {
  store?.removeItem(STORAGE_KEY);
}

export function isStrapMuted(store: Store | null = deviceStore()): boolean {
  try {
    return store?.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function muteStrap(store: Store | null = deviceStore()): void {
  store?.setItem(MUTED_KEY, '1');
}

const within = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && v >= lo && v <= hi ? v : undefined);

/** Las noches con algún dato útil, de lo que devuelve la lista de «wellness» de Intervals; lo que no tenga sentido se descarta. */
export function nightsFrom(data: unknown): StrapNight[] {
  if (!Array.isArray(data)) return [];
  const out: StrapNight[] = [];
  for (const row of data as Record<string, unknown>[]) {
    const date = typeof row?.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.id) ? row.id : null;
    if (!date) continue;
    const seconds = within(row.sleepSecs, 3600, 16 * 3600);
    const hrv = within(row.hrv, HRV_MIN_RMSSD, HRV_MAX_RMSSD);
    const restingHr = within(row.restingHR, HR_MIN, HR_MAX);
    if (seconds === undefined && hrv === undefined && restingHr === undefined) continue;
    out.push({
      date,
      // Al minuto: 17640 s son 4 h 54.
      ...(seconds !== undefined ? { sleepHours: Math.round(seconds / 60) / 60 } : {}),
      ...(hrv !== undefined ? { hrv: Math.round(hrv * 10) / 10 } : {}),
      ...(restingHr !== undefined ? { restingHr: Math.round(restingHr) } : {}),
    });
  }
  return out;
}

/** Una lectura de Intervals (solo GET): la clave va en la cabecera, nunca en la dirección. */
async function getJson(credentials: IntervalsCredentials, path: string, fetchFn: typeof fetch): Promise<unknown> {
  let auth: string;
  try {
    auth = btoa(`API_KEY:${credentials.apiKey}`);
  } catch {
    throw new IntervalsError('clave');
  }
  const url = `https://intervals.icu/api/v1/athlete/${encodeURIComponent(credentials.athleteId)}/${path}`;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetchFn(url, { headers: { Authorization: `Basic ${auth}` }, cache: 'no-store', signal: abort.signal });
    if (response.status === 401 || response.status === 403 || response.status === 404) throw new IntervalsError('clave');
    if (!response.ok) throw new IntervalsError('red');
    return await response.json();
  } catch (error) {
    if (error instanceof IntervalsError) throw error;
    throw new IntervalsError('red');
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchNights(credentials: IntervalsCredentials, oldestIso: string, newestIso: string, fetchFn: typeof fetch = fetch): Promise<StrapNight[]> {
  return nightsFrom(await getJson(credentials, `wellness?oldest=${oldestIso}&newest=${newestIso}`, fetchFn));
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Los pasos de un día, de la lista de «wellness»; null si no vienen o no tienen sentido. */
export function stepsFrom(data: unknown, dateIso: string): number | null {
  if (!Array.isArray(data)) return null;
  const row = (data as Record<string, unknown>[]).find((r) => r?.id === dateIso);
  return within(row?.steps, 1, 200_000) ?? null;
}

/** Las actividades de la lista de Intervals que se pueden leer (una de Strava llega vacía): su hora, su duración, su pulso y su carga. */
export function activitiesFrom(data: unknown): StrapActivity[] {
  if (!Array.isArray(data)) return [];
  const out: StrapActivity[] = [];
  for (const row of data as Record<string, unknown>[]) {
    const start = typeof row?.start_date_local === 'string' ? row.start_date_local.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/) : null;
    const seconds = within(row.moving_time, 60, 12 * 3600) ?? within(row.elapsed_time, 60, 12 * 3600);
    if (!start || seconds === undefined) continue;
    const trimp = within(row.trimp, 0, 2000) ?? within(row.hr_load, 0, 2000);
    out.push({
      id: String(row.id ?? `${start[1]}T${start[2]}:${start[3]}`),
      date: start[1],
      startHour: Number(start[2]) + Number(start[3]) / 60,
      minutes: Math.round((seconds / 60) * 10) / 10,
      avgHr: within(row.average_heartrate, HR_MIN, 230) ?? null,
      maxHr: within(row.max_heartrate, HR_MIN, 230) ?? null,
      trimp: trimp === undefined ? null : trimp,
      name: typeof row.name === 'string' ? row.name : 'Actividad',
    });
  }
  return out;
}

/** Lo que ha medido la pulsera ese día: sus actividades y sus pasos. Si una de las dos lecturas falla, se enseña la otra; si fallan las dos, falla. */
export async function fetchStrapDay(credentials: IntervalsCredentials, dateIso: string, fetchFn: typeof fetch = fetch): Promise<StrapDay> {
  if (!isDate(dateIso)) throw new IntervalsError('red');
  const [activities, wellness] = await Promise.allSettled([
    getJson(credentials, `activities?oldest=${dateIso}&newest=${dateIso}`, fetchFn),
    getJson(credentials, `wellness?oldest=${dateIso}&newest=${dateIso}`, fetchFn),
  ]);
  if (activities.status === 'rejected' && wellness.status === 'rejected') throw activities.reason;
  return {
    date: dateIso,
    steps: wellness.status === 'fulfilled' ? stepsFrom(wellness.value, dateIso) : null,
    activities: activities.status === 'fulfilled' ? activitiesFrom(activities.value).filter((a) => a.date === dateIso) : [],
    fetchedAt: Date.now(),
  };
}
