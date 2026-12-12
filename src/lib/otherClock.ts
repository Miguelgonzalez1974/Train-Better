/**
 * Lo último que se cronometró como «otra cosa» (no el WOD): para que «Añadir entreno» y «Hice otra cosa» lo recojan y salga ya puesta la
 * duración. Solo vale el mismo día: al día siguiente no se ofrece.
 */
const KEY = 'train-better:clock-other';

export interface OtherClockStop {
  date: string;
  name: string;
  seconds: number;
  /** Cuándo arrancó el registro de pulso de ese cronómetro (ver `WodHeartRecord.startedAt`), si lo hubo. */
  heartStartedAt?: number;
}

export function saveOtherClock(date: string, name: string, seconds: number, heartStartedAt?: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ date, name, seconds: Math.round(seconds), ...(heartStartedAt !== undefined ? { heartStartedAt } : {}) } satisfies OtherClockStop));
  } catch {
    // sin almacenamiento: solo se pierde la comodidad de rellenar los minutos
  }
}

export function readOtherClock(date: string): OtherClockStop | null {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<OtherClockStop>) : null;
    return v && v.date === date && typeof v.name === 'string' && typeof v.seconds === 'number' && v.seconds >= 60 ? (v as OtherClockStop) : null;
  } catch {
    return null;
  }
}

/** Los minutos de un cronometrado, redondeados a 5 como los del resto de registros (mínimo 5). */
export function otherClockMinutes(stop: OtherClockStop | null): number | null {
  return stop ? Math.max(5, Math.round(stop.seconds / 60 / 5) * 5) : null;
}
