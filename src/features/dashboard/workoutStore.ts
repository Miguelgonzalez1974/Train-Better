import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { AthleteProfile, DayWorkout, MobilityLogEntry } from '../../data/athlete/types';
import { withMobilityDone } from '../../engine/mobility';
import { shiftIso } from '../../engine/energy';
import { isRestMarked, withRestUnmarked } from '../../engine/restDays';
import { resetUpcomingSessions } from '../../lib/sessionCacheReset';

/**
 * Guardar y borrar los entrenos (y la movilidad) añadidos a mano. Lo usan el Dashboard y la pestaña Sesión, así que los dos hacen exactamente lo mismo.
 * Cada función devuelve el perfil ya guardado, para refrescar la pantalla.
 */

/**
 * `keepToday`: la sesión de hoy no se toca (se añade desde la pestaña Sesión, con ella delante). Tampoco se toca si ya la has empezado, se pida o no.
 */
function applyWorkouts(todayIso: string, change: (list: DayWorkout[]) => DayWorkout[], keepToday = false): AthleteProfile {
  const current = athleteRepository.getProfile();
  athleteRepository.saveProfile({ ...current, workouts: change(current.workouts ?? []) });
  // Un entreno de más o de menos cambia la carga: lo que queda por generar se rehace.
  const started = athleteRepository.getWorkLog().some((w) => w.date === todayIso);
  resetUpcomingSessions(keepToday || started ? shiftIso(todayIso, 1) : todayIso);
  return athleteRepository.getProfile();
}

export function saveWorkoutEntry(todayIso: string, workout: DayWorkout, keepToday = false): AthleteProfile {
  // Si al final entrenas, el día deja de ser un descanso.
  const current = athleteRepository.getProfile();
  if (workout.date === todayIso && isRestMarked(current.restDates, todayIso)) athleteRepository.saveProfile(withRestUnmarked(current, todayIso));
  return applyWorkouts(todayIso, (list) => [...list.filter((x) => x.id !== workout.id), workout], keepToday);
}

/** Borra el entreno y devuelve con qué deshacerlo (null si no estaba). */
export function removeWorkoutEntry(todayIso: string, id: string, keepToday = false): { profile: AthleteProfile; undo: (() => AthleteProfile) | null } {
  const removed = athleteRepository.getProfile().workouts?.find((w) => w.id === id);
  const profile = applyWorkouts(todayIso, (list) => list.filter((x) => x.id !== id), keepToday);
  return { profile, undo: removed ? () => applyWorkouts(todayIso, (list) => [...list.filter((x) => x.id !== id), removed], keepToday) : null };
}

/** La movilidad no rehace el día de hoy, solo los que vienen. */
function saveForTomorrow(todayIso: string, next: AthleteProfile): AthleteProfile {
  athleteRepository.saveProfile(next);
  resetUpcomingSessions(shiftIso(todayIso, 1));
  return athleteRepository.getProfile();
}

export function saveMobilityEntry(todayIso: string, entry: MobilityLogEntry): AthleteProfile {
  return saveForTomorrow(todayIso, withMobilityDone(athleteRepository.getProfile(), entry));
}

export function removeMobilityEntry(todayIso: string, id: string): { profile: AthleteProfile; undo: (() => AthleteProfile) | null } {
  const current = athleteRepository.getProfile();
  const removed = current.mobilityLog?.find((m) => m.id === id);
  const profile = saveForTomorrow(todayIso, { ...current, mobilityLog: (current.mobilityLog ?? []).filter((m) => m.id !== id) });
  return { profile, undo: removed ? () => saveMobilityEntry(todayIso, removed) : null };
}
