/**
 * Rex guía: en tres momentos del día sale de su esquina, se pone debajo de la tarjeta que toca y, al tocarlo, lleva allí. Aquí solo se decide
 * cuál toca; cada indicación sale una vez al día.
 */
export type GuideId = 'checkin' | 'entrenar' | 'hecha';

export const GUIDE_TEXT: Record<GuideId, string> = {
  checkin: 'Falta tu check-in',
  entrenar: 'Te toca entrenar',
  hecha: '¡Hecha! Mira tu resumen',
};

/** Sin historial que diga a qué hora entrenas, «Te toca entrenar» sale a partir de esta hora. */
const DEFAULT_FROM = 15;
/** Antes de tu hora habitual, con cuánta antelación avisa. */
const LEAD_HOURS = 2;
/** A partir de aquí ya no anima a entrenar. */
const UNTIL = 22;

export interface GuideInput {
  isToday: boolean;
  needCheckin: boolean;
  /** Qué es hoy la tarjeta de la sesión: `pending`, `done`, `rest`… */
  card: string;
  /** La sesión de hoy es de recuperación activa: no se anima a «entrenar». */
  recovery: boolean;
  /** Ya la has empezado. */
  started: boolean;
  hour: number;
  /** La hora a la que sueles entrenar ese día; null si no hay datos. */
  usualHour: number | null;
}

/** Lo que Rex podría señalar ahora, lo más importante primero. */
export function guideOptions(i: GuideInput): GuideId[] {
  if (!i.isToday) return [];
  if (i.card === 'done') return ['hecha'];
  const options: GuideId[] = [];
  if (i.needCheckin) options.push('checkin');
  const from = i.usualHour === null ? DEFAULT_FROM : i.usualHour - LEAD_HOURS;
  if (i.card === 'pending' && !i.recovery && !i.started && i.hour >= from && i.hour < UNTIL) options.push('entrenar');
  return options;
}

export function pickGuide(i: GuideInput, seen: readonly string[]): GuideId | null {
  return guideOptions(i).find((id) => !seen.includes(id)) ?? null;
}

const KEY = 'tb-rex-guide';

export function loadGuideSeen(storage: Pick<Storage, 'getItem'> | null, day: string): GuideId[] {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null') as { day: string; ids: GuideId[] } | null;
    return saved && saved.day === day && Array.isArray(saved.ids) ? saved.ids : [];
  } catch {
    return [];
  }
}

export function saveGuideSeen(storage: Pick<Storage, 'setItem'> | null, day: string, ids: GuideId[]): void {
  try {
    storage?.setItem(KEY, JSON.stringify({ day, ids }));
  } catch {
    /* sin almacenamiento: volverá a señalar al recargar */
  }
}
