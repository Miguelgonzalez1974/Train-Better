import type { AthleteProfile, DailySession, DayLightColor, DayLightInfo, ReadinessCheck, SessionHistoryEntry } from '../data/athlete/types';
import type { CompetitionDay } from './competition';
import { isShortNight } from './energy';
import { computeAcwr } from './loadMetrics';
import { loadHistoryFor, readinessAt } from './readinessAt';

/**
 * El semáforo del día: con lo que cuentas por la mañana y lo que miden tus datos, el día sale verde, ámbar o rojo y eso
 * cambia lo que entrenas (no solo el porcentaje de la carga), como haría un entrenador de verdad:
 *   - Verde: sesión completa y permiso para apretar algo más en el WOD.
 *   - Ámbar: mantienes el estímulo con menos coste: una serie menos de fuerza, WOD más corto y una sola superserie de accesorio.
 *   - Rojo: no es día de entrenar duro: sesión de recuperación activa (movilidad, técnica ligera y aeróbico suave).
 * Con menos de 6 h dormidas el día no sale verde. Tú puedes elegir otra cosa (`AthleteProfile.dayChoice`): ir más suave o, un paso, apretar más.
 * Solo hay semáforo si hiciste el check-in de hoy y hay nota de preparación; si no, el día sale como siempre.
 */

/** Preparación (0-100) desde la que el día es verde y por debajo de la cual (incluida) es rojo. */
export const LIGHT_GREEN_FROM = 65;
export const LIGHT_RED_UNTIL = 40;
/** Cerca de una competición se aprieta menos: hay que llegar fresco, no acumular fatiga. */
export const LIGHT_GREEN_FROM_PEAK = 70;
export const LIGHT_RED_UNTIL_PEAK = 45;
/** Una HRV por debajo de tu rango solo hunde un día ámbar a rojo si la preparación ya va floja. */
const HRV_RED_BELOW = 50;

/** Cuánto recorta (o sube) un día de cada color: series de fuerza y oly, y volumen del WOD. */
export const AMBER_STRENGTH_SETS = 0.8;
export const AMBER_WOD_VOLUME = 0.75;
export const GREEN_WOD_VOLUME = 1.05;
/** Superseries de accesorio máximas en día ámbar. */
export const AMBER_MAX_SUPERSETS = 1;

export interface DayLightInput {
  /** Preparación de hoy (0-100); null = sin nota, sin semáforo. */
  readiness: number | null;
  /** La HRV (media de 7 días, o la de hoy si no hay media) cae por debajo de tu rango. */
  hrvLow: boolean;
  /** Carga acumulada muy alta (ACWR en zona alta). */
  loadHigh: boolean;
  /** Agujetas fuertes en alguna zona (o el eje de agujetas en "alto"). */
  soreStrong: boolean;
  /** Has dicho que amaneces mal: el día no sale verde aunque la cifra lo permita. */
  feltBad?: boolean;
  /** Has dormido menos de 6 h: tampoco sale verde. */
  shortNight?: boolean;
  /** Hay una competición cerca (pico, taper o activación): umbrales más exigentes. */
  nearCompetition: boolean;
}

const COLORS: DayLightColor[] = ['rojo', 'ambar', 'verde'];
export const LIGHT_LABEL: Record<DayLightColor, { name: string; short: string }> = {
  verde: { name: 'Día verde', short: 'a por todas' },
  ambar: { name: 'Día ámbar', short: 'mantener sin acumular' },
  rojo: { name: 'Día rojo', short: 'recuperar' },
};

/** El color del día y sus motivos, a partir de los datos de hoy (puro: sin perfil ni historial). */
export function computeDayLight(input: DayLightInput): DayLightInfo | null {
  const { readiness, hrvLow, loadHigh, soreStrong, feltBad, shortNight, nearCompetition } = input;
  if (readiness === null) return null;
  const greenFrom = nearCompetition ? LIGHT_GREEN_FROM_PEAK : LIGHT_GREEN_FROM;
  const redUntil = nearCompetition ? LIGHT_RED_UNTIL_PEAK : LIGHT_RED_UNTIL;
  let level = readiness >= greenFrom ? 2 : readiness > redUntil ? 1 : 0;
  const reasons = [`Preparación ${readiness} %`];

  if (hrvLow && level === 2) {
    level = 1;
    reasons.push('HRV por debajo de tu rango');
  } else if (hrvLow && level === 1 && readiness < HRV_RED_BELOW) {
    level = 0;
    reasons.push('HRV por debajo de tu rango');
  }
  if (loadHigh && level === 2) {
    level = 1;
    reasons.push('carga acumulada muy alta');
  }
  if (soreStrong && level === 2) {
    level = 1;
    reasons.push('agujetas fuertes');
  }
  if (feltBad && level === 2) {
    level = 1;
    reasons.push('amaneces mal');
  }
  if (shortNight && level === 2) {
    level = 1;
    reasons.push('noche corta');
  }
  if (nearCompetition && level === 2) reasons.push('cerca de la competición: sin empujar de más');
  return { color: COLORS[level], reasons };
}

/**
 * El semáforo de `date` con el perfil y el historial: calcula la preparación (con el check-in de hoy) y recoge el resto de
 * señales. Null si no hay check-in hoy o aún no hay nota.
 */
export function resolveDayLight(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  date: Date,
  check: ReadinessCheck | undefined,
  comp: CompetitionDay | null,
): DayLightInfo | null {
  if (!check) return null;
  const score = readinessAt(profile, history, date);
  const acwr = computeAcwr(loadHistoryFor(profile, history), date);
  const light = computeDayLight({
    readiness: score.total,
    hrvLow: check.hrvVs === 'bajo',
    loadHigh: !acwr.coldStart && acwr.zone === 'alta',
    soreStrong: check.soreness === 'alto' || Object.values(check.soreZones ?? {}).some((level) => level === 2),
    feltBad: check.overall === 'mal',
    shortNight: isShortNight(check),
    nearCompetition: comp !== null && (comp.phase === 'pico-1' || comp.phase === 'pico' || comp.phase === 'taper' || comp.phase === 'activacion'),
  });
  return light && withDayChoice(light, profile.dayChoice?.[check.date]);
}

/**
 * El semáforo con lo que has elegido: un color por encima o por debajo. No se sube desde verde ni se baja desde rojo, y desde rojo solo se llega
 * a ámbar. Si la elección no cabe (el color cambió), manda el semáforo.
 */
export function withDayChoice(light: DayLightInfo, choice: -1 | 0 | 1 | undefined): DayLightInfo {
  if (!choice) return light;
  const color: DayLightColor | undefined = COLORS[COLORS.indexOf(light.color) + choice];
  return color ? { color, reasons: light.reasons, choice, proposed: light.color } : light;
}

/** El color que dice CÓMO LLEGAS (el del semáforo), hayas elegido lo que hayas elegido. */
export const feltLight = (light: DayLightInfo): DayLightColor => light.proposed ?? light.color;

/** Lo que se lee junto al nombre del día: lo que significa o lo que has elegido. */
export function lightShort(light: DayLightInfo): string {
  if (light.choice === -1) return 'vas más suave';
  if (light.choice === 1) return light.color === 'verde' ? 'entrenas completo' : 'subido a ámbar';
  return LIGHT_LABEL[light.color].short;
}

/** Guarda cómo quieres entrenar ese día. Ir más suave quita además la dureza que hubieras subido. */
export function withTodayChoice(profile: AthleteProfile, dateIso: string, choice: -1 | 0 | 1): AthleteProfile {
  const next = { ...profile, dayChoice: { ...(profile.dayChoice ?? {}), [dateIso]: choice } };
  return choice === -1 && next.hardness?.[dateIso] ? { ...next, hardness: { ...next.hardness, [dateIso]: 0 as const } } : next;
}

/** ¿Depende de tu elección que hoy se haga el test de «Tu nivel»? No si ya lo aplaza otra cosa (una descarga, la competición…). */
export const levelTestDue = (session: Pick<DailySession, 'levelTest' | 'levelTestPostponed' | 'deloadReason'>): boolean =>
  !session.deloadReason && (Boolean(session.levelTest) || session.levelTestPostponed?.reason === 'preparacion');

export interface LightOption {
  choice: -1 | 0 | 1;
  label: string;
  text: string;
  /** Si hoy toca un test de «Tu nivel»: con esta opción se mantiene (si no, se aplaza). */
  keepsTest: boolean;
}

const AMBER_TEXT = '1 serie menos de fuerza y oly, WOD un 25 % más corto y 1 sola superserie de accesorio.';
const RECOVERY_TEXT = 'Recuperación activa: movilidad, técnica ligera y aeróbico suave.';

/** Las formas de entrenar que se ofrecen según tu semáforo (`lowCheckIn`: el check-in de hoy ya marca poca energía). */
export function lightOptions(proposed: DayLightColor, lowCheckIn: boolean): LightOption[] {
  const own = { verde: 'La sesión completa, tal como está prevista.', ambar: AMBER_TEXT, rojo: RECOVERY_TEXT }[proposed];
  const first: LightOption = { choice: 0, label: 'Como propone', text: own, keepsTest: proposed === 'verde' && !lowCheckIn };
  if (proposed === 'verde') return [first, { choice: -1, label: 'Más suave', text: AMBER_TEXT, keepsTest: false }];
  if (proposed === 'rojo') return [first, { choice: 1, label: 'Subir a ámbar', text: AMBER_TEXT, keepsTest: false }];
  return [
    first,
    { choice: 1, label: 'Completo', text: 'La sesión prevista, sin recortes.', keepsTest: true },
    { choice: -1, label: 'Más suave', text: RECOVERY_TEXT, keepsTest: false },
  ];
}

/** Lo que el semáforo hace a la sesión de hoy, en una frase para "por qué mi sesión es así". */
export function lightReason(light: DayLightInfo, applied: { push: boolean; hasAccessory: boolean }): string {
  const why = light.reasons.join(', ');
  if (light.choice) {
    const start = `${LIGHT_LABEL[feltLight(light)].name} (${why})`;
    if (light.color === 'verde') return `${start}: has elegido entrenar completo, sin los recortes. Las cargas siguen ajustadas por tu check-in; para si algo no va.`;
    if (light.choice === 1) return `${start}: has elegido subir a ámbar — una serie menos de fuerza y un WOD más corto en vez de recuperación.`;
    if (light.color === 'rojo') return `${start}: has elegido ir más suave — recuperación activa: movilidad, técnica ligera y aeróbico suave.`;
    return `${start}: has elegido ir más suave — una serie menos de fuerza, un WOD más corto${applied.hasAccessory ? ' y una sola superserie de accesorio' : ''}.`;
  }
  if (light.color === 'rojo') return `Día rojo (${why}): hoy no toca entrenar duro, la sesión es recuperación activa — movilidad, técnica ligera y aeróbico suave. Mañana te lo agradecerá.`;
  if (light.color === 'ambar') {
    return `Día ámbar (${why}): mantienes el estímulo con menos coste — una serie menos de fuerza, un WOD más corto${applied.hasAccessory ? ' y una sola superserie de accesorio' : ''}.`;
  }
  return applied.push
    ? `Día verde (${why}): llegas bien, así que hay permiso para apretar algo más en el WOD.`
    : `Día verde (${why}): la sesión va completa, tal como está prevista.`;
}
