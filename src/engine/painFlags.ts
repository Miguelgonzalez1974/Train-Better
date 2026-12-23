import type { PainArea, PainFlag } from '../data/athlete/types';
import type { MovementPattern } from '../data/movements/types';
import { isoDiffDays } from './periodization';

export const PAIN_AREA_LABEL: Record<PainArea, string> = {
  hombro: 'Hombro',
  'cadera-lumbar': 'Cadera / lumbar',
  rodilla: 'Rodilla',
  'codo-muneca': 'Codo / muñeca',
};

/** Patrones de movimiento que el motor evita mientras un aviso de esa zona este activo. */
export const PAIN_AREA_PATTERNS: Record<PainArea, MovementPattern[]> = {
  hombro: ['verticalPush', 'verticalPull', 'olyLift'],
  'cadera-lumbar': ['hinge', 'squat', 'olyLift', 'carry'],
  // Rodilla: sentadillas y zancadas, saltos (cajon, burpees) e impacto ciclico (correr, comba, lanzadera).
  rodilla: ['squat', 'lunge', 'jump', 'impact'],
  'codo-muneca': ['horizontalPush', 'gymnastics'],
};

/** Lo que evita el motor con un aviso de cada zona, dicho en cristiano (para explicarlo en la tarjeta de la mañana). */
export const PAIN_AREA_AVOID_TEXT: Record<PainArea, string> = {
  hombro: 'empujes y tirones por encima de la cabeza y la halterofilia',
  'cadera-lumbar': 'bisagras, sentadillas, halterofilia y cargas',
  rodilla: 'sentadillas, zancadas, saltos e impacto',
  'codo-muneca': 'empujes horizontales y gimnásticos',
};

/** Respuesta a "¿cómo sigue?" de un aviso activo: sigue igual, va mejor (caduca en unos días) o ya pasó (se quita). */
export type PainFollowUp = 'sigue' | 'mejor' | 'paso';

/** Días que se mantiene un aviso que "va mejor" antes de caducar solo (y empezar la vuelta progresiva a la carga). */
export const PAIN_BETTER_DAYS = 3;

function addIsoDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Aplica lo que el atleta contesta por la mañana a cada aviso activo. "Ya pasó" lo quita hoy (clearedDate: la carga de
 * sus patrones vuelve de forma progresiva); "Va mejor" lo deja caducar en `PAIN_BETTER_DAYS` días si duraba más (o no
 * caducaba nunca); "Sigue" no toca nada. Un aviso sin respuesta se queda como estaba. Lo contestado vale para la zona entera: si
 * hubiera dos avisos guardados de la misma, los dos cambian (si no, al quitar uno aparecería el otro).
 */
export function applyPainFollowUps(painFlags: PainFlag[] | undefined, answers: Record<string, PainFollowUp>, todayIso: string): PainFlag[] {
  const limit = addIsoDays(todayIso, PAIN_BETTER_DAYS);
  const byArea = new Map((painFlags ?? []).filter((f) => answers[f.id]).map((f) => [f.area, answers[f.id]]));
  return (painFlags ?? []).map((f) => {
    const answer = byArea.get(f.area);
    if (answer === 'paso' && !f.clearedDate) return { ...f, clearedDate: todayIso };
    if (answer === 'mejor' && !f.clearedDate && (f.until === null || f.until > limit)) return { ...f, until: limit };
    return f;
  });
}

export type PainDuration = 'dias' | 'semanas' | 'indefinido';

const PAIN_DURATION_DAYS: Record<PainDuration, number | null> = {
  dias: 5,
  semanas: 12,
  indefinido: null,
};

/** Cómo se dice cada duración al elegirla. */
export const PAIN_DURATION_LABEL: Record<PainDuration, string> = { dias: 'Unos días', semanas: '1-2 semanas', indefinido: 'Hasta quitarlo' };

/** Una molestia nueva contada en el check-in: la zona y cuánto crees que va a durar. */
export interface NewPain {
  area: PainArea;
  duration: PainDuration;
}

/**
 * Suma los avisos nuevos a los que ya había. Si una zona ya tenía un aviso activo, el nuevo lo sustituye (igual que «Me duele algo» de Rex): nunca hay dos
 * avisos vivos de la misma zona. Devuelve los avisos nuevos aparte, para poder explicarlos.
 */
export function addPainFlags(painFlags: PainFlag[] | undefined, pains: NewPain[], todayIso: string, newId: () => string): { painFlags: PainFlag[]; added: PainFlag[] } {
  const added: PainFlag[] = pains.map((p) => ({ id: newId(), area: p.area, createdDate: todayIso, until: resolvePainFlagUntil(todayIso, p.duration) }));
  const areas = new Set(added.map((f) => f.area));
  const kept = (painFlags ?? []).filter((f) => !(areas.has(f.area) && getActivePainFlags([f], todayIso).length > 0));
  return { painFlags: [...kept, ...added], added };
}

/** Calcula `until` a partir de la duracion elegida en el picker — null = hasta que el atleta lo quite a mano. */
export function resolvePainFlagUntil(createdDateIso: string, duration: PainDuration): string | null {
  const days = PAIN_DURATION_DAYS[duration];
  if (days === null) return null;
  const until = new Date(createdDateIso);
  until.setDate(until.getDate() + days);
  return until.toISOString().slice(0, 10);
}

/** Cuál de dos avisos de la misma zona dura más (sin fecha de fin gana a cualquiera). */
const lasts = (f: PainFlag) => f.until ?? '9999-12-31';

/**
 * Avisos vigentes hoy, uno por zona — filtra los caducados (until pasado) y los que el atleta ya quito (clearedDate). Si hay
 * guardados dos de la misma zona, cuenta el que mas dura.
 */
export function getActivePainFlags(painFlags: PainFlag[] | undefined, todayIso: string): PainFlag[] {
  const live = (painFlags ?? []).filter((f) => !f.clearedDate && (f.until === null || f.until >= todayIso));
  const best = new Map<PainArea, PainFlag>();
  for (const f of live) {
    const kept = best.get(f.area);
    if (!kept || lasts(f) > lasts(kept)) best.set(f.area, f);
  }
  return live.filter((f) => best.get(f.area) === f);
}

/** Quita hoy todos los avisos vivos de la zona del aviso `id` (no se borran: la carga de esos patrones vuelve en rampa). */
export function clearPainArea(painFlags: PainFlag[] | undefined, id: string, todayIso: string): PainFlag[] {
  const area = (painFlags ?? []).find((f) => f.id === id)?.area;
  return (painFlags ?? []).map((f) => (f.area === area && !f.clearedDate && (f.until === null || f.until >= todayIso) ? { ...f, clearedDate: todayIso } : f));
}

/** Semanas durante las que la carga de un patron vuelve de forma progresiva tras quitar (o caducar) un aviso. */
export const PAIN_REINTRO_WEEKS = 2;
const PAIN_REINTRO_DAYS = PAIN_REINTRO_WEEKS * 7;
/** Carga inicial (fraccion del 100%) el primer dia tras el fin del aviso — sube en linea recta hasta 1.0 al final de la ventana. */
const PAIN_REINTRO_START_FACTOR = 0.6;

/** Fecha ISO en la que un aviso dejo de estar activo — el atleta lo quito (clearedDate) o caduco solo (until). */
function painFlagEndDate(flag: PainFlag): string | null {
  if (flag.clearedDate) return flag.clearedDate;
  return flag.until; // null = indefinido, sigue activo
}

/**
 * Patrones que estan en "reintroduccion progresiva" hoy y su factor de carga (0.6 -> 1.0). Un patron
 * entra aqui cuando su aviso mas reciente termino (a mano o por caducidad) hace menos de
 * PAIN_REINTRO_WEEKS y ninguno sigue activo. Si varios avisos coinciden sobre el mismo patron, gana
 * el mas conservador (factor mas bajo). Vacio si no hay ninguno.
 */
export function getPainReintroPatterns(painFlags: PainFlag[] | undefined, todayIso: string): Map<MovementPattern, number> {
  const result = new Map<MovementPattern, number>();
  const flags = painFlags ?? [];
  const stillActive = new Set(getActivePainFlags(flags, todayIso).flatMap((f) => PAIN_AREA_PATTERNS[f.area]));

  for (const flag of flags) {
    const end = painFlagEndDate(flag);
    if (!end) continue;
    const daysSinceEnd = isoDiffDays(end, todayIso);
    if (daysSinceEnd < 0 || daysSinceEnd >= PAIN_REINTRO_DAYS) continue;

    const factor = PAIN_REINTRO_START_FACTOR + (1 - PAIN_REINTRO_START_FACTOR) * (daysSinceEnd / PAIN_REINTRO_DAYS);
    for (const pattern of PAIN_AREA_PATTERNS[flag.area]) {
      if (stillActive.has(pattern)) continue; // otro aviso de la misma zona aun activo: se evita, no se reintroduce
      result.set(pattern, Math.min(result.get(pattern) ?? 1, factor));
    }
  }
  return result;
}

/** Factor de carga (<= 1) a aplicar hoy dado el/los patron(es) implicados — el mas conservador entre ellos, o 1 si ninguno esta en reintroduccion. */
export function getPainReintroFactor(reintro: Map<MovementPattern, number>, patterns: MovementPattern[]): number {
  let factor = 1;
  for (const p of patterns) {
    const f = reintro.get(p);
    if (f !== undefined) factor = Math.min(factor, f);
  }
  return factor;
}

/**
 * Quita el conjunto de avisos que ya cerraron/caducaron hace mas de PAIN_REINTRO_WEEKS — su ventana
 * de reintroduccion tambien ha pasado, ya no influyen en nada. Se llama al guardar el perfil para
 * que la lista no crezca sin limite (los avisos activos e "indefinidos" nunca se tocan).
 */
export function prunePainFlags(painFlags: PainFlag[] | undefined, todayIso: string): PainFlag[] {
  return (painFlags ?? []).filter((f) => {
    const end = painFlagEndDate(f);
    if (!end) return true;
    return isoDiffDays(end, todayIso) < PAIN_REINTRO_DAYS;
  });
}

/** Union de patrones a evitar hoy segun los avisos activos — vacio si no hay ninguno. */
export function getAvoidedPatterns(painFlags: PainFlag[] | undefined, todayIso: string): Set<MovementPattern> {
  const active = getActivePainFlags(painFlags, todayIso);
  const patterns = active.flatMap((f) => PAIN_AREA_PATTERNS[f.area]);
  return new Set(patterns);
}

/**
 * Palabras que delatan un patron dentro del TEXTO de un WOD de referencia (Fran, Grace, "Cindy"...): sus
 * listas de movimientos son ids del catalogo o texto libre ("run 1 mile"), y no siempre traen todos los del
 * formato. Solo los patrones que un aviso de molestia puede evitar y que se reconocen sin ambiguedad.
 */
const PAIN_PATTERN_KEYWORDS: Partial<Record<MovementPattern, RegExp>> = {
  squat: /squat|thruster|wall[- ]?ball|pistol|cluster/i,
  lunge: /lunge|step[- ]?up|sled push/i,
  jump: /jump|burpee|box\b|skater|hop/i,
  impact: /double[- ]?under|single[- ]?under|\bdu\b|jump rope|skipping|\brun\b|running|sprint|shuttle|\bmile\b|\b\d+\s?m run\b/i,
  hinge: /deadlift|good[- ]?morning|kettlebell swing|\bkb swing|swing|hip thrust/i,
  verticalPush: /handstand push|hspu|shoulder press|push press|push jerk|strict press|jerk/i,
  olyLift: /snatch|clean|jerk/i,
  carry: /carry|farmer|yoke|suitcase/i,
};

/**
 * True si un WOD de referencia lleva algun movimiento que un aviso de molestia activo evita: por los ids
 * de su lista de movimientos (patron del catalogo) o por las palabras de su formato. Un benchmark es una
 * pieza unica con formato fijo: si choca con el aviso no se escala movimiento a movimiento, se elige otro.
 */
export function benchmarkConflictsWithPain(
  wod: { movements: string[]; format: string },
  avoided: Set<MovementPattern>,
  movementOf: (movementId: string) => { pattern: MovementPattern; alsoPatterns?: MovementPattern[] } | undefined,
): boolean {
  if (avoided.size === 0) return false;
  for (const id of wod.movements) {
    const m = movementOf(id);
    if (m && avoidsMovement(avoided, m)) return true;
  }
  for (const p of avoided) {
    const re = PAIN_PATTERN_KEYWORDS[p];
    if (re && re.test(`${wod.movements.filter((m) => !movementOf(m)).join(' ')} ${wod.format}`)) return true;
  }
  return false;
}

/**
 * True si un movimiento carga alguno de los patrones que evitan los avisos activos: su patron principal o
 * cualquiera de los secundarios (`alsoPatterns`: un devil's press es halterofilia y tambien un burpee con salto).
 */
export function avoidsMovement(avoided: Set<MovementPattern>, m: { pattern: MovementPattern; alsoPatterns?: MovementPattern[] }): boolean {
  if (avoided.size === 0) return false;
  return avoided.has(m.pattern) || (m.alsoPatterns?.some((p) => avoided.has(p)) ?? false);
}

/**
 * Filtra un pool de movimientos evitando los patrones marcados. Si el filtro lo deja vacio, devuelve VACIO: con un
 * aviso de molestia activo es mejor no programar ese elemento (un accesorio, un calentamiento, un corte de la
 * recuperacion...) que caer al pool completo y programar justo lo que duele. Antes caia al pool completo "para no
 * bloquear la sesion", y con la rodilla mal salian step-ups, box jumps y jumping lunges como accesorio (sus
 * roles de accesorio solo tienen movimientos de rodilla). Quien llama ya maneja el pool vacio.
 */
export function filterAvoidingPain<T extends { pattern: MovementPattern; alsoPatterns?: MovementPattern[] }>(pool: T[], avoided: Set<MovementPattern>): T[] {
  if (avoided.size === 0) return pool;
  return pool.filter((m) => !avoidsMovement(avoided, m));
}
