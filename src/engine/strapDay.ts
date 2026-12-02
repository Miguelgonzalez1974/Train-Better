/**
 * LO QUE HA MEDIDO LA PULSERA EN UN DÍA, a través de Intervals.icu (Zepp → Intervals): las actividades que Zepp detecta por su cuenta y los pasos. De
 * momento SOLO INFORMA: se enseña junto a la energía y no la cambia. Puro.
 */

export interface StrapActivity {
  id: string;
  date: string;
  /** Hora de inicio en horas («10,4» = 10:24). */
  startHour: number;
  minutes: number;
  avgHr: number | null;
  maxHr: number | null;
  /** La carga por pulso (TRIMP) que calcula Intervals; null si no la trae. */
  trimp: number | null;
  name: string;
}

export interface StrapDay {
  date: string;
  steps: number | null;
  activities: StrapActivity[];
  /** Cuándo se leyó (ms): «actualizado a las 12:58». */
  fetchedAt: number;
}

/** Puntos de energía que vale cada punto de TRIMP: la misma proporción de partida que el pulso del WOD (ver `engine/wodHeart.ts`). */
export const TRIMP_PER_POINT = 7;
/** Una actividad cuenta como tu sesión si al menos esta parte de ella cae dentro de su hora. */
export const SESSION_OVERLAP = 0.5;

export const trimpPoints = (trimp: number): number => Math.round(trimp / TRIMP_PER_POINT);

/** «10:24». */
export function clockOf(hour: number): string {
  const total = Math.round(hour * 60);
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** «3099» → «3.099» (siempre con punto, también las cuatro cifras). */
export const withThousands = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export interface SessionWindow {
  startHour: number;
  endHour: number;
}

/**
 * Reparte lo que Zepp detectó: lo que cae en la hora de tu sesión es tu sesión (aunque Zepp la parta en trozos) y lo demás, actividad suelta.
 * Sin hora de sesión conocida, todo queda suelto.
 */
export function splitBySession(activities: StrapActivity[], session: SessionWindow | null): { inSession: StrapActivity[]; loose: StrapActivity[] } {
  if (!session) return { inSession: [], loose: activities };
  const inSession: StrapActivity[] = [];
  const loose: StrapActivity[] = [];
  for (const a of activities) {
    const end = a.startHour + a.minutes / 60;
    const overlap = Math.max(0, Math.min(end, session.endHour) - Math.max(a.startHour, session.startHour));
    (a.minutes > 0 && overlap >= SESSION_OVERLAP * (a.minutes / 60) ? inSession : loose).push(a);
  }
  return { inSession, loose };
}

export interface StrapBlockItem {
  label: string;
  detail?: string;
  value: string;
  /** Una palabra pequeña bajo el valor. */
  sub?: string;
}

export interface StrapBlock {
  items: StrapBlockItem[];
  foot: string;
  /** Un aviso sobre cómo leerlo. */
  note?: string;
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
const minutesOf = (list: StrapActivity[]) => Math.round(sum(list.map((a) => a.minutes)));
/** Los puntos de energía del conjunto, o null si ninguna trae carga. */
function pointsOf(list: StrapActivity[]): number | null {
  const loads = list.map((a) => a.trimp).filter((t): t is number => t !== null);
  return loads.length > 0 ? trimpPoints(sum(loads)) : null;
}
const valueOf = (points: number | null) => (points === null ? '—' : `≈ −${points}`);
function pulseOf(list: StrapActivity[]): string | undefined {
  const withHr = list.filter((a) => a.avgHr !== null && a.minutes > 0);
  if (withHr.length === 0) return undefined;
  const avg = Math.round(sum(withHr.map((a) => a.avgHr! * a.minutes)) / sum(withHr.map((a) => a.minutes)));
  const max = Math.max(...list.map((a) => a.maxHr ?? 0));
  return `pulso medio ${avg}${max > 0 ? `, máximo ${max}` : ''}`;
}
const joinTimes = (list: StrapActivity[]) => {
  const times = [...list].sort((a, b) => a.startHour - b.startHour).slice(0, 3).map((a) => clockOf(a.startHour));
  return times.length > 1 ? `${times.slice(0, -1).join(', ')} y ${times[times.length - 1]}` : (times[0] ?? '');
};

/** El bloque «Lo que mide tu pulsera»; null si no hay nada que enseñar. */
export function buildStrapBlock(day: StrapDay | null, session: SessionWindow | null, isToday: boolean): StrapBlock | null {
  if (!day || (day.steps === null && day.activities.length === 0)) return null;
  const { inSession, loose } = splitBySession(day.activities, session);
  const items: StrapBlockItem[] = [];

  if (inSession.length > 0) {
    const first = [...inSession].sort((a, b) => a.startHour - b.startHour)[0];
    items.push({ label: `Tu sesión · ${clockOf(first.startHour)} · ${minutesOf(inSession)} min`, detail: pulseOf(inSession), value: valueOf(pointsOf(inSession)), sub: 'por el pulso' });
  }
  if (!session) {
    // Sin una sesión anotada con su hora, cada actividad va por separado (las más largas primero).
    for (const a of [...loose].sort((x, y) => y.minutes - x.minutes).slice(0, 3)) {
      items.push({ label: `Actividad · ${clockOf(a.startHour)} · ${Math.round(a.minutes)} min`, detail: pulseOf([a]), value: valueOf(pointsOf([a])) });
    }
    if (loose.length > 3) items.push({ label: `${loose.length - 3} más`, value: '' });
  } else if (loose.length > 0) {
    items.push({ label: `${loose.length} ${loose.length === 1 ? 'actividad suelta' : 'actividades sueltas'} · ${minutesOf(loose)} min`, detail: `${joinTimes(loose)}${pulseOf(loose) ? `, ${pulseOf(loose)}` : ''}`, value: valueOf(pointsOf(loose)) });
  }
  if (day.steps !== null) items.push({ label: isToday ? 'Pasos de hoy' : 'Pasos de ese día', value: withThousands(day.steps) });

  const at = new Date(day.fetchedAt);
  return {
    items,
    foot: isToday ? `Zepp → Intervals · actualizado a las ${clockOf(at.getHours() + at.getMinutes() / 60)}. Si falta algo, abre Zepp.` : 'Zepp → Intervals · datos de ese día.',
    ...(inSession.length > 0 ? { note: 'El pulso suele quedarse corto en fuerza y halterofilia: por eso no manda.' } : {}),
  };
}
