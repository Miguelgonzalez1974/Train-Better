/**
 * Los WOD de la «Temporada 2027» son WOD reales del catálogo, fijados de antemano (`data/library/temporada2027Picks.ts`). Aquí están las
 * reglas con las que se eligieron y con las que se busca otro si hoy no toca el fijado (una molestia, o «Otro WOD»):
 *  · sin carrera (rodilla);
 *  · que no choque con la fuerza y el oly del día;
 *  · la duración que pide la fase, con el sábado como el largo y el viernes corto;
 *  · sin muscle-ups ni GHD (van en una pieza corta aparte, con su dosis) ni material que quizá no haya.
 */

import { isTeamWod } from '../data/movements/excluded';
import { getMovementById } from '../data/movements';
import { temporadaDay, temporadaWeekAt, type TemporadaWeek } from './temporada2027';
import { getCatalogWod, getWodCatalog, type CatalogWod } from './wodCatalog';
import { SEASON_PICKS } from '../data/library/temporada2027Picks';
import { getWodProfile } from './wodProfile';
import { namesAll, structureFromBenchmark, structureFromLibrary } from './wodStructure';
import { getLibraryWod } from '../data/library/libraryWods';
import { benchmarkWorkouts } from '../data/movements/benchmarkWods';

const RUNNING = /\brun(s|ning)?\b|carrera|correr|corriendo|\bmile\b|\bsprint/i;
/** Material que no se da por hecho, aunque el WOD lo nombre solo en el texto. */
const GEAR = /sandbag|saco|atlas|yoke|d-?ball|sled|trineo|pegboard|parallette|anillas|\brings?\b|ghd|muscle[- ]?up|rope climb|cuerda de trepar|handstand/i;
/** Fuera del WOD: lo que va en su pieza aparte, lo muy técnico y lo que pide material que quizá no tenga. */
const NEVER = new Set([
  'run', 'shuttle-run', 'bar-muscle-up', 'ring-muscle-up', 'ghd-situp', 'rope-climb', 'handstand-push-up', 'kipping-hspu', 'handstand-walk', 'sled-push', 'sled-row', 'ski-erg',
]);
/** Tests y WOD que no se repiten como WOD de un día. */
const TEST_IDS = new Set(['bm:fran', 'bm:2k-row', 'bm:5k-row']);

/** Lunes = 0; sábado = 5. El jueves (3) es el aeróbico suave y no sale de aquí. */
export function seasonWeekday(dateIso: string): number {
  return (new Date(`${dateIso}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** Minutos que pide ese día: según la fase de la semana, corto el viernes y largo el sábado. */
export function seasonBand(week: TemporadaWeek, weekday: number): [number, number] {
  const soft = week.soft || week.n === 24;
  const [week_, friday, saturday]: [number, number][] | [[number, number], [number, number], [number, number]] = soft
    ? [[8, 12], [6, 10], [13, 20]]
    : week.block === 'base'
      ? [[12, 20], [8, 14], [21, 35]]
      : week.block === 'tecnica'
        ? [[9, 16], [7, 12], [18, 28]]
        : week.block === 'fuerza'
          ? [[7, 13], [5, 10], [15, 24]]
          : [[5, 12], [4, 9], [12, 20]];
  return weekday === 5 ? saturday : weekday === 4 ? friday : week_;
}

/** Lo que no puede llevar el WOD de ese día por lo que ya carga (o cargará) la barra. */
function clashes(id: string, weekday: number): boolean {
  const m = getMovementById(id);
  if (!m) return true;
  const barbell = m.equipment.some((e) => /barbell|barra/i.test(e));
  // De lunes a viernes el oly va después: nada de halterofilia con barra antes.
  if (weekday !== 5 && m.pattern === 'olyLift' && barbell) return true;
  // Sentadilla el lunes y el sábado.
  if ((weekday === 0 || weekday === 5) && m.pattern === 'squat') return true;
  // Banca y clean & jerk el martes.
  if (weekday === 1 && (m.pattern === 'verticalPush' || m.pattern === 'horizontalPush' || /clean|jerk/.test(id))) return true;
  // El sábado viene detrás del peso muerto pesado.
  if (weekday === 5 && /deadlift/.test(id) && id !== 'sumo-deadlift-high-pull') return true;
  // Press el miércoles; el peso muerto se guarda para el viernes.
  if (weekday === 2 && (m.pattern === 'verticalPush' || /deadlift/.test(id))) return true;
  // El viernes: sin peso muerto ni bisagra, y sin sentadilla con barra, que el sábado hay front squat.
  return weekday === 4 && (m.pattern === 'hinge' || (m.pattern === 'squat' && barbell));
}

/** Repeticiones de un movimiento en una vuelta a lo que diga la estructura. */
function repsOf(w: CatalogWod, ids: RegExp): { total: number; amrap: boolean } {
  const structure =
    w.origin === 'library'
      ? structureFromLibrary(getLibraryWod(w.refId)!)
      : structureFromBenchmark(benchmarkWorkouts.find((b) => b.id === w.refId)!.format, w.movementIds, benchmarkWorkouts.find((b) => b.id === w.refId)!.timeCapMinutes ?? null);
  const total = structure.work.filter((l) => l.movementId && ids.test(l.movementId) && l.unit === 'reps').reduce((n, l) => n + l.amount, 0);
  return { total, amrap: structure.kind === 'amrap' };
}

const PULLS = /^(toes-to-bar|chest-to-bar-pull-up|kipping-pull-up|butterfly-pull-up|strict-pull-up)$/;

/** Si ese WOD del catálogo vale para la temporada en ese día (sin mirar la duración). */
function fitsDay(w: CatalogWod, weekday: number): boolean {
  if (!w.usable || w.unresolved.length > 0 || w.movementIds.length === 0 || w.movementIds.length > 6) return false;
  if (TEST_IDS.has(w.id) || isTeamWod(w.text) || RUNNING.test(w.text) || GEAR.test(w.text) || w.format === 'maxReps' || w.format === 'other') return false;
  if (w.movementIds.some((id) => NEVER.has(id) || clashes(id, weekday))) return false;
  // El texto tiene que poder leerse solo: con sus movimientos escritos.
  if (w.origin === 'benchmark' && !namesAll(w.text, w.movementIds)) return false;
  // Sin sentadilla el lunes y el sábado, tampoco la que va dentro de una cargada o arrancada.
  if ((weekday === 0 || weekday === 5) && /squat\s*(clean|snatch)/i.test(w.text)) return false;
  const profile = getWodProfile(w.id);
  if (!profile || profile.structure !== 'full' || profile.confidence === 'baja' || profile.expectedMin === null) return false;
  // Tope de dominadas y toes-to-bar: en un AMRAP, por vuelta.
  const { total, amrap } = repsOf(w, PULLS);
  return total <= (amrap ? 20 : 90);
}

/** Todos los WOD que valen para esa fecha (vacío si ese día no lleva WOD: jueves, domingo, festivo, tests o cierre). */
export function seasonCandidates(dateIso: string): CatalogWod[] {
  const week = temporadaWeekAt(dateIso);
  const day = temporadaDay(dateIso);
  const weekday = seasonWeekday(dateIso);
  if (!week || !day || day.rest || day.isTest || weekday === 3) return [];
  const [min, max] = seasonBand(week, weekday);
  const soft = week.soft || week.n === 24;
  return getWodCatalog().filter((w) => {
    if (!fitsDay(w, weekday)) return false;
    const profile = getWodProfile(w.id)!;
    return profile.expectedMin! >= min && profile.expectedMin! <= max && (!soft || profile.load.label === 'ligera' || profile.load.label === 'media');
  });
}

const hash = (text: string): number => {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const USED = new Set(Object.values(SEASON_PICKS));

/**
 * El WOD de la temporada de una fecha: el fijado, salvo que `blocked` lo descarte (una molestia). `variant` > 0 («Otro WOD») va pasando a otros
 * que cumplen las mismas reglas y no están fijados en ningún otro día. `null` si ese día no lleva WOD de temporada o no queda ninguno.
 */
export function seasonWodFor(dateIso: string, blocked: (w: CatalogWod) => boolean, variant = 0): { wod: CatalogWod; changed: boolean } | null {
  const fixed = getCatalogWod(SEASON_PICKS[dateIso] ?? '');
  if (!fixed) return null;
  const others = () =>
    seasonCandidates(dateIso)
      .filter((w) => !USED.has(w.id) && !blocked(w))
      .sort((a, b) => hash(`${dateIso}|${a.id}`) - hash(`${dateIso}|${b.id}`));
  const options = blocked(fixed) ? others() : variant === 0 ? [fixed] : [fixed, ...others()];
  const wod = options[variant % Math.max(options.length, 1)];
  return wod ? { wod, changed: wod.id !== fixed.id } : null;
}
