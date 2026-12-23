import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { AthleteProfile, DailySession, DayLightInfo, Goal, LevelTestKey, SessionHistoryEntry } from '../../data/athlete/types';
import { feltLight } from '../../engine/dayLight';
import { generateSessionForDate, hasActiveTrainingStructure, isCachedSessionOrphaned, isCachedSessionStale } from '../../engine/generateSession';
import { getDayPlan, getWeekdayIndex, toLocalIsoDate } from '../../engine/periodization';
import { withExtraLoad } from '../../engine/companionLoad';
import { estimatePlannedStrain } from '../../engine/plannedStrain';
import { isRestMarked } from '../../engine/restDays';
import { dayStrain } from '../../engine/strain';
import { buildStrainTarget } from '../../engine/strainTarget';
import { ensureWeekLocked } from './weeklyLock';

/**
 * Lo que se sabe de cada día de una semana (hecho, sin registrar, previsto, descanso, con su esfuerzo): lo comparten la tira de Planificación
 * y la de semana del Dashboard, y la ventana de un día (`WeekDayModal`).
 */

export const DAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** El lunes (a las 00:00) de la semana de `date`. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date);
  start.setDate(start.getDate() - getWeekdayIndex(date));
  start.setHours(0, 0, 0, 0);
  return start;
}

/** Lo que se dibuja de cada día de la semana. */
export interface WeekDay {
  kind: 'done' | 'missed' | 'planned' | 'rest';
  /** El test de nivel previsto ese día (si se aplaza, no se marca). */
  test?: LevelTestKey;
  /** Descanso que el atleta marcó a propósito ("Hoy descanso"), no el que toca por la plantilla. */
  chosen?: boolean;
  /** La sesión de ese día se apartó con «No voy a hacerla»: se quedó sin hacer o pasó al día siguiente. */
  skipped?: 'sin-hacer' | 'movida';
  /** Esfuerzo (0-100): el real si está hecho, el previsto si no. */
  strain: number;
  emphasis?: 'fuerza' | 'metcon';
  /** Color del semáforo de hoy (solo hoy y con el check-in hecho). */
  light?: DayLightInfo['color'];
  /** Franja del objetivo del día; `estimated` = aún no está fijado (día que falta o hoy sin check-in). */
  band?: { low: number; high: number; estimated: boolean };
}

/** Los siete días (de lunes a domingo) de la semana que empieza en `monday`, desplazada `weekOffset` semanas. */
export function weekDatesOf(today: Date, weekOffset: number): Date[] {
  const monday = startOfWeek(today);
  monday.setDate(monday.getDate() + weekOffset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return d;
  });
}

/** La sesión prevista de un día aún sin registrar: la cacheada o, si no la hay, la generada y sellada. */
export function sessionForDate(profile: AthleteProfile, history: SessionHistoryEntry[], goals: Goal[], date: Date): DailySession | null {
  const dateIso = toLocalIsoDate(date);
  const cached = athleteRepository.getCachedSession(dateIso);
  // Ignora una sesión periodizada huérfana (su macro/programa se borró) —se limpia de verdad al
  // borrar la estructura— o generada por una versión anterior del motor (se regenera abajo,
  // determinista, y se re-cachea sellada). Aquí solo hay días futuros sin registrar.
  // El bloqueo semanal se resuelve antes de servir la cache: una re-planificacion tras un dia
  // perdido puede dejar la sesion cacheada de este dia contradiciendo al bloqueo nuevo.
  const structured = hasActiveTrainingStructure(profile, dateIso);
  const lockedProfile = structured ? ensureWeekLocked(profile, history, goals, dateIso) : profile;
  if (
    cached &&
    !isCachedSessionOrphaned(cached, profile, dateIso) &&
    !isCachedSessionStale(cached, lockedProfile.weeklyLocks?.[dateIso], history, lockedProfile.painFlags, lockedProfile.regenVariants?.[dateIso] ?? 0)
  ) {
    return cached;
  }
  // Sin macrociclo NI programa de fuerza activo ese dia y nada elegido todavia: no se
  // auto-genera ni se muestra "Mantenimiento" — mismo criterio que la vista de "Sesion de hoy".
  if (!structured) return null;
  const fresh = generateSessionForDate(lockedProfile, history, date, goals);
  athleteRepository.saveCachedSession(fresh);
  return fresh;
}

/** La sesión que había prevista para un día pasado sin registrar: la cacheada (la que se vio ese día) o, si no, la que se generó con el historial de entonces. */
export function plannedForPastDate(profile: AthleteProfile, history: SessionHistoryEntry[], goals: Goal[], date: Date): DailySession | null {
  const dateIso = toLocalIsoDate(date);
  const cached = athleteRepository.getCachedSession(dateIso);
  if (cached && !isCachedSessionOrphaned(cached, profile, dateIso)) return cached;
  if (!hasActiveTrainingStructure(profile, dateIso)) return null;
  return generateSessionForDate(profile, history.filter((h) => h.date < dateIso), date, goals);
}

/**
 * Lo que se pinta en cada día de un vistazo: qué fue (hecho, no registrado, previsto, descanso), cuánto esfuerzo (real si
 * ya se hizo, previsto si no: la misma estimación de la sesión de hoy) y de qué va (fuerza o metcon).
 */
export function buildWeekDays(profile: AthleteProfile, history: SessionHistoryEntry[], goals: Goal[], todayIso: string, weekDates: Date[]): WeekDay[] {
  const { trainingDaysPerWeek } = profile;
  const classify = (date: Date, index: number): WeekDay => {
    const dateIso = toLocalIsoDate(date);
    const entry = history.find((h) => h.date === dateIso);
    const isTrainingDay = getDayPlan(index, trainingDaysPerWeek).isTrainingDay;
    // La franja es el objetivo del día. El de ayer y el de hoy es el que se fijó por la mañana; el de los días que faltan
    // no existe todavía (se fija con el check-in de ese día) y se estima con lo que se sabe hoy.
    const stored = profile.strainTargets?.[dateIso];
    const futureOrToday = dateIso >= todayIso;
    const band = stored ?? (futureOrToday ? buildStrainTarget(profile, history, dateIso) : undefined);
    const bandInfo = band ? { low: band.low, high: band.high, estimated: dateIso > todayIso || band.provisional } : undefined;
    if (entry) return { kind: 'done', strain: dayStrain(entry) ?? 0, band: bandInfo };
    if (dateIso <= todayIso && isRestMarked(profile.restDates, dateIso)) return { kind: 'rest', strain: 0, chosen: true };
    // Un día pasado en el que no hubo sesión del macro pero sí un entreno añadido a mano (o el programa de fuerza) cuenta como hecho, no como olvidado.
    if (dateIso < todayIso) {
      const extra = withExtraLoad(profile, [], { orphans: true }).find((h) => h.date === dateIso);
      if (extra) return { kind: 'done', strain: dayStrain(extra) ?? 0, band: bandInfo };
      return { kind: isTrainingDay ? 'missed' : 'rest', strain: 0, band: isTrainingDay ? bandInfo : undefined };
    }
    const session = isTrainingDay ? sessionForDate(profile, history, goals, date) : null;
    if (!session || session.isRestDay) return { kind: 'rest', strain: 0 };
    const planned = estimatePlannedStrain(session, history);
    return {
      kind: 'planned',
      strain: planned?.strain ?? 0,
      emphasis: session.dayEmphasis,
      light: dateIso === todayIso && session.dayLight ? feltLight(session.dayLight) : undefined,
      band: bandInfo,
      test: session.levelTest?.key,
    };
  };
  return weekDates.map((date, index) => {
    const day = classify(date, index);
    const dateIso = toLocalIsoDate(date);
    const skipped = profile.sessionCache?.[dateIso]?.skipped;
    // Con la sesión ya registrada no hay nada apartado que señalar.
    return skipped && !history.some((h) => h.date === dateIso) ? { ...day, skipped: skipped.moved ? 'movida' : 'sin-hacer' } : day;
  });
}
