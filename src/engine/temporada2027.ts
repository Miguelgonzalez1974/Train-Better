/**
 * La «Temporada 2027»: un macro escrito de antemano, del 4 de enero al 30 de junio. Cada semana tiene sus series, repeticiones y
 * porcentajes fijos sobre el 1RM, así que se puede ver entera desde el primer día. Este módulo son solo datos y fechas (sin motor),
 * para que `periodization.ts` pueda leerlo sin ciclos; la sesión de cada día la monta `generateSession.ts`.
 */

export const TEMPORADA_ID = 'temporada-2027';
export const TEMPORADA_START = '2027-01-04';
export const TEMPORADA_END = '2027-06-30';

export type TemporadaBlock = 'tests' | 'base' | 'tecnica' | 'santa' | 'fuerza' | 'pico' | 'cierre';

export const TEMPORADA_BLOCK_LABEL: Record<TemporadaBlock, string> = {
  tests: 'Tests',
  base: 'Base',
  tecnica: 'Técnica',
  santa: 'Semana Santa · descarga',
  fuerza: 'Fuerza',
  pico: 'Pico',
  cierre: 'Cierre',
};

export interface TemporadaWeek {
  /** 1 a 26. */
  n: number;
  block: TemporadaBlock;
  /** Fase equivalente del macro (1 acumulación, 2 intensificación, 3 pico, 4 descarga): la usan el WOD y la interfaz. */
  phase: 1 | 2 | 3 | 4;
  /** Fuerza: series × repeticiones al `pct` % del 1RM. En las semanas de tests y de cierre, 0. */
  sets: number;
  reps: number;
  pct: number;
  /** Snatch y clean & jerk: % del 1RM de cada uno. */
  olyPct: number;
  /** Semana suave (descarga). */
  soft?: boolean;
}

type Row = [TemporadaBlock, TemporadaWeek['phase'], number, number, number, number, boolean?];

// bloque, fase, series, reps, % fuerza, % oly, suave
const ROWS: Row[] = [
  ['tests', 1, 0, 0, 0, 0],
  ['base', 1, 5, 8, 65, 65],
  ['base', 1, 5, 8, 68, 68],
  ['base', 1, 5, 6, 72, 70],
  ['base', 1, 6, 5, 75, 72],
  ['base', 1, 5, 5, 78, 75],
  ['base', 4, 3, 5, 65, 60, true],
  ['tecnica', 2, 4, 5, 75, 70],
  ['tecnica', 2, 5, 4, 77, 73],
  ['tecnica', 2, 5, 3, 80, 77],
  ['tecnica', 2, 4, 3, 82, 80],
  ['santa', 4, 3, 3, 65, 65, true],
  ['fuerza', 2, 5, 5, 80, 75],
  ['fuerza', 2, 5, 4, 83, 80],
  ['fuerza', 2, 6, 3, 86, 83],
  ['fuerza', 2, 5, 2, 90, 87],
  ['fuerza', 4, 3, 3, 70, 65, true],
  ['pico', 3, 5, 3, 85, 80],
  ['pico', 3, 5, 2, 87, 83],
  ['pico', 3, 4, 2, 90, 87],
  ['pico', 4, 3, 2, 75, 70, true],
  ['pico', 3, 5, 1, 90, 90],
  ['pico', 3, 4, 1, 92, 92],
  ['pico', 4, 3, 1, 85, 82],
  ['tests', 3, 0, 0, 0, 0],
  ['cierre', 4, 0, 0, 0, 0],
];

export const TEMPORADA_WEEKS: TemporadaWeek[] = ROWS.map(([block, phase, sets, reps, pct, olyPct, soft], i) => ({
  n: i + 1,
  block,
  phase,
  sets,
  reps,
  pct,
  olyPct,
  ...(soft ? { soft: true } : {}),
}));

/** Festivos de toda España dentro de la temporada. */
export const TEMPORADA_HOLIDAYS: Record<string, string> = {
  '2027-01-06': 'Reyes',
  '2027-03-26': 'Viernes Santo',
  '2027-05-01': '1 de mayo',
};

/** El oly que va después del WOD se hace cansado: técnica antes que kilos, así que no pasa de este %. */
const OLY_AFTER_WOD_MAX_PCT = 80;

/** Días entre dos fechas `aaaa-mm-dd`, sin que un cambio de hora las mueva. */
function daysFrom(fromIso: string, toIso: string): number {
  const utc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((utc(toIso) - utc(fromIso)) / 86_400_000);
}

export function temporadaWeekAt(dateIso: string): TemporadaWeek | null {
  if (dateIso < TEMPORADA_START || dateIso > TEMPORADA_END) return null;
  return TEMPORADA_WEEKS[Math.floor(daysFrom(TEMPORADA_START, dateIso) / 7)] ?? null;
}

/** Fecha del lunes de la semana `n` (1-26). */
export function temporadaMonday(n: number): string {
  const d = new Date(Date.UTC(2027, 0, 4 + 7 * (n - 1)));
  return d.toISOString().slice(0, 10);
}

/** La fase del macro en la semana `weeksSince` (0 = la primera): semanas seguidas de la misma fase forman un tramo. */
export function temporadaPhaseAt(weeksSince: number): { phaseIndex: 1 | 2 | 3 | 4; weekInPhase: number; phaseLengthWeeks: number } {
  const i = Math.min(Math.max(weeksSince, 0), TEMPORADA_WEEKS.length - 1);
  const phase = TEMPORADA_WEEKS[i].phase;
  let start = i;
  let end = i;
  while (start > 0 && TEMPORADA_WEEKS[start - 1].phase === phase) start -= 1;
  while (end < TEMPORADA_WEEKS.length - 1 && TEMPORADA_WEEKS[end + 1].phase === phase) end += 1;
  return { phaseIndex: phase, weekInPhase: i - start + 1, phaseLengthWeeks: end - start + 1 };
}

export interface TemporadaLift {
  movementId: 'back-squat' | 'bench-press' | 'strict-press' | 'deadlift' | 'front-squat';
  sets: number;
  reps: number;
  pct: number;
  /** Test de 1RM: `sets`, `reps` y `pct` no cuentan. */
  max?: boolean;
}

export interface TemporadaOly {
  movementId: 'snatch' | 'clean-and-jerk';
  sets: number;
  reps: number;
  pct: number;
  /** Olas 3-2-1 (dos olas); `pct` es el de la última serie. */
  waves?: boolean;
  max?: boolean;
  /** Complejo del bloque (`data/complexes.ts`): sustituye a las series; `sets` y `reps` son las de reserva si una molestia lo quita. */
  complexId?: string;
  /** Tirón después del complejo, al % del 1RM. */
  pullPct?: number;
}

export interface TemporadaAccessory {
  movementId: string;
  sets: number;
  reps: string;
}

export interface TemporadaDay {
  week: TemporadaWeek;
  /** Si el día no se entrena (festivo o cierre): la frase que lo explica. */
  rest?: string;
  isTest: boolean;
  strength: TemporadaLift[];
  oly: TemporadaOly[];
  /** El oly va antes que la fuerza (día pesado del pico y días de tests); si no, después del WOD. */
  olyFirst: boolean;
  testWod?: 'fran' | 'row2k' | 'run5k';
  /** Jueves de tests: muscle-ups seguidos y metros de handstand walk. */
  gymTest?: boolean;
  /** Gimnasia del principio, unos 10 minutos (`hsw` handstand walk, `mu` muscle-up). */
  skills: ('hsw' | 'mu')[];
  /** La gimnasia de hoy es técnica suave (jueves). */
  lightSkills?: boolean;
  /** Accesorios y core que completan lo del día. */
  accessory: TemporadaAccessory[];
}

// Cada habilidad 3 días: handstand walk lunes y miércoles, muscle-up martes y viernes, y las dos suaves el jueves.
const SKILLS_BY_WEEKDAY: TemporadaDay['skills'][] = [['hsw'], ['mu'], ['hsw'], ['hsw', 'mu'], ['mu'], []];

/** Un complejo por bloque: lunes de snatch y martes de clean & jerk, sin mezclar, y el mismo mientras dura el bloque. */
const COMPLEX_BY_BLOCK: Partial<Record<TemporadaBlock, { snatch: string; 'clean-and-jerk': string; pull: number }>> = {
  base: { snatch: 'sn-tres-alturas', 'clean-and-jerk': 'cl-hang-escalera', pull: 90 },
  tecnica: { snatch: 'sn-pausa', 'clean-and-jerk': 'cl-clean-2jerk', pull: 95 },
  santa: { snatch: 'sn-pausa', 'clean-and-jerk': 'cl-clean-2jerk', pull: 0 },
  fuerza: { snatch: 'sn-pull-hang-ohs', 'clean-and-jerk': 'cl-clasico', pull: 100 },
};

const acc = (movementId: string, sets: number, reps: string): TemporadaAccessory => ({ movementId, sets, reps });

const ACCESSORY_BY_WEEKDAY: TemporadaAccessory[][] = [
  [acc('romanian-deadlift', 3, '10'), acc('reverse-lunge', 3, '8 por pierna'), acc('hollow-hold', 3, '30 s'), acc('side-plank-hold', 3, '30 s por lado')],
  [acc('chest-supported-row', 4, '10'), acc('face-pull', 3, '15'), acc('overhead-triceps-extension', 3, '12')],
  [acc('strict-pull-up', 4, '5-8'), acc('lateral-raise', 3, '12-15'), acc('dead-bug', 3, '10 por lado')],
  [],
  [acc('pallof-press', 3, '10 por lado'), acc('farmers-carry', 3, '40 m'), acc('ab-wheel-rollout', 3, '8-10')],
  [acc('ghd-hip-extension', 3, '12'), acc('hanging-leg-raise', 3, '10'), acc('band-pull-apart', 3, '20')],
];

const lift = (movementId: TemporadaLift['movementId'], sets: number, reps: number, pct: number): TemporadaLift => ({ movementId, sets, reps, pct });
const maxLift = (movementId: TemporadaLift['movementId']): TemporadaLift => ({ movementId, sets: 0, reps: 1, pct: 100, max: true });
const maxOly = (movementId: TemporadaOly['movementId']): TemporadaOly => ({ movementId, sets: 0, reps: 1, pct: 100, max: true });

function olySet(week: TemporadaWeek, movementId: TemporadaOly['movementId'], pct: number): TemporadaOly {
  const base = { movementId, pct };
  if (week.soft) return { ...base, sets: 4, reps: 2 };
  if (week.block === 'base') return { ...base, sets: 5, reps: 3 };
  if (week.block === 'tecnica') return { ...base, sets: 5, reps: 2 };
  if (week.block === 'fuerza') return { ...base, sets: 6, reps: 1, waves: true };
  return { ...base, sets: week.n === 24 ? 4 : 6, reps: 1 };
}

/** El oly de lunes (snatch) y martes (clean & jerk): el complejo del bloque, algo más ligero que las series sueltas. */
function olyComplex(week: TemporadaWeek, movementId: TemporadaOly['movementId'], pct: number): TemporadaOly {
  const block = COMPLEX_BY_BLOCK[week.block];
  if (!block) return olySet(week, movementId, pct);
  return {
    movementId,
    pct: pct - 5,
    sets: week.soft ? 3 : 5,
    reps: 2,
    complexId: block[movementId],
    ...(week.soft || !block.pull ? {} : { pullPct: block.pull }),
  };
}

/** Qué toca un día de la temporada; `null` si la fecha no es de la temporada o es domingo. */
export function temporadaDay(dateIso: string): TemporadaDay | null {
  const week = temporadaWeekAt(dateIso);
  if (!week) return null;
  const weekday = daysFrom(TEMPORADA_START, dateIso) % 7; // 0 = lunes
  if (weekday === 6) return null;
  const empty: TemporadaDay = { week, isTest: false, strength: [], oly: [], olyFirst: false, skills: [], accessory: [] };

  const holiday = TEMPORADA_HOLIDAYS[dateIso];
  if (holiday) return { ...empty, rest: `Festivo (${holiday}): hoy movilidad. No se recupera nada, el plan sigue mañana.` };
  if (week.block === 'cierre') return { ...empty, rest: 'Cierre de temporada: descanso y movilidad.' };

  if (week.block === 'tests') {
    const test = { ...empty, isTest: true, olyFirst: true };
    switch (weekday) {
      case 0:
        return { ...test, strength: [maxLift('back-squat')], oly: [maxOly('snatch')] };
      case 1:
        return { ...test, strength: [maxLift('bench-press')], oly: [maxOly('clean-and-jerk')], testWod: 'fran' };
      case 2:
        return { ...test, oly: [{ movementId: 'snatch', sets: 4, reps: 2, pct: 65 }] };
      case 3:
        // La gimnasia del jueves de tests es el propio máximo (`gymTest`).
        return { ...test, testWod: 'row2k', gymTest: true };
      case 4:
        return { ...test, strength: [maxLift('deadlift'), maxLift('strict-press')] };
      default:
        return { ...test, strength: [maxLift('front-squat')], testWod: 'run5k' };
    }
  }

  const { sets, reps, pct } = week;
  const afterWod = Math.min(week.olyPct, OLY_AFTER_WOD_MAX_PCT);
  // Fuerza y pico: un día a la semana el oly va fresco, antes de la fuerza y al % entero, alternando snatch (lunes) y clean & jerk (martes).
  const heavyDay = (week.block === 'fuerza' || week.block === 'pico') && !week.soft ? (week.n % 2 === 0 ? 0 : 1) : null;
  const olyFirst = heavyDay === weekday;
  const main = olyFirst ? week.olyPct : afterWod;

  const day: TemporadaDay = {
    ...empty,
    skills: SKILLS_BY_WEEKDAY[weekday],
    ...(weekday === 3 ? { lightSkills: true } : {}),
    // En las semanas suaves, dos series de cada accesorio.
    accessory: ACCESSORY_BY_WEEKDAY[weekday].map((a) => (week.soft ? { ...a, sets: 2 } : a)),
  };

  switch (weekday) {
    case 0:
      return { ...day, strength: [lift('back-squat', sets, reps, pct)], oly: [olyComplex(week, 'snatch', main)], olyFirst };
    case 1:
      return { ...day, strength: [lift('bench-press', sets, reps, pct)], oly: [olyComplex(week, 'clean-and-jerk', main)], olyFirst };
    case 2:
      return { ...day, strength: [lift('strict-press', sets, reps, pct)], oly: [olySet(week, 'snatch', afterWod - 10)] };
    case 3:
      return day;
    case 4:
      return {
        ...day,
        strength: [lift('deadlift', Math.max(2, sets - 1), reps, pct)],
        oly: [olySet(week, 'snatch', afterWod - 5), olySet(week, 'clean-and-jerk', afterWod - 5)],
      };
    default:
      return { ...day, strength: [lift('front-squat', sets, reps, pct)] };
  }
}
