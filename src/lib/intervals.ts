import { HR_MAX, HR_MIN, HRV_MAX_RMSSD, HRV_MIN_RMSSD } from '../engine/hrv';
import type { StrapNight } from '../engine/strapNights';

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
}

export function clearIntervals(store: Store | null = deviceStore()): void {
  store?.removeItem(STORAGE_KEY);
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

export async function fetchNights(credentials: IntervalsCredentials, oldestIso: string, newestIso: string, fetchFn: typeof fetch = fetch): Promise<StrapNight[]> {
  let auth: string;
  try {
    auth = btoa(`API_KEY:${credentials.apiKey}`);
  } catch {
    throw new IntervalsError('clave');
  }
  const url = `https://intervals.icu/api/v1/athlete/${encodeURIComponent(credentials.athleteId)}/wellness?oldest=${oldestIso}&newest=${newestIso}`;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetchFn(url, { headers: { Authorization: `Basic ${auth}` }, cache: 'no-store', signal: abort.signal });
    if (response.status === 401 || response.status === 403 || response.status === 404) throw new IntervalsError('clave');
    if (!response.ok) throw new IntervalsError('red');
    return nightsFrom(await response.json());
  } catch (error) {
    if (error instanceof IntervalsError) throw error;
    throw new IntervalsError('red');
  } finally {
    clearTimeout(timer);
  }
}
