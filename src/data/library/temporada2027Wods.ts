/**
 * El jueves suave de la «Temporada 2027» (aeróbico para recuperar, sin carrera) y las dosis de GHD y muscle-up. Los WOD de los demás días son
 * reales, del catálogo (`temporada2027Picks.ts`).
 */

import type { LibraryWod } from './libraryWods';

/** [cabecera, objetivo, tope en minutos (0 = sin tope), «cantidad movimiento, …»] */
type Row = [header: string, goal: string, cap: number, moves: string];

const EASY: Row[] = [
  ['45 min AMRAP', '', 0, '500m row, 15cal air-bike, 15 abmat-situp, 40m farmers-carry'],
  ['45 min AMRAP', '', 0, '15cal air-bike, 400m row, 10 v-up, 40m farmers-carry'],
  ['45 min AMRAP', '', 0, '500m row, 15cal air-bike, 30 double-under, 15 abmat-situp'],
  ['45 min AMRAP', '', 0, '20cal air-bike, 500m row, 10 push-up, 20 abmat-situp'],
];

/** Nombres en inglés para el texto original, que es el que lee la explicación y el reloj. */
const ENGLISH: Record<string, string> = {
  row: 'Row',
  run: 'Run',
  'air-bike': 'Assault Bike',
  'double-under': 'Double-unders',
  burpee: 'Burpees',
  'lateral-burpee': 'Lateral Burpees',
  'bar-facing-burpee': 'Bar-facing Burpees',
  'burpee-box-jump-over': 'Burpee Box Jump Overs',
  'box-jump-over': 'Box Jump Overs',
  'wall-ball': 'Wall Balls',
  thruster: 'Thrusters',
  'dumbbell-thruster': 'Dumbbell Thrusters',
  'air-squat': 'Air Squats',
  'toes-to-bar': 'Toes-to-bar',
  'chest-to-bar-pull-up': 'Chest-to-bar Pull-ups',
  'ring-row': 'Ring Rows',
  'push-up': 'Push-ups',
  'hand-release-push-up': 'Hand-release Push-ups',
  'wall-walk': 'Wall Walks',
  'kettlebell-swing-russian': 'Russian KB Swings',
  'kettlebell-swing-american': 'American KB Swings',
  'dumbbell-snatch': 'Dumbbell Snatches',
  'dumbbell-hang-clean': 'Dumbbell Hang Cleans',
  'shoulder-to-overhead': 'Shoulder to Overhead',
  'abmat-situp': 'AbMat Sit-ups',
  'v-up': 'V-ups',
  'ghd-situp': 'GHD Sit-ups',
  'bar-muscle-up': 'Bar Muscle-ups',
  'farmers-carry': "Farmer's Carry",
};

export interface SeasonWod extends LibraryWod {
  /** Tope en minutos; 0 = sin tope (un AMRAP o un EMOM acaban solos). */
  cap: number;
  week: number;
}

const LADDER = /^(\d+(?:-\d+)+)\s*(reps)?/;

/** «500m» → «500 m», «15cal» → «15 cal». */
const spaced = (qty: string): string => qty.replace(/(\d)(m|cal)$/, '$1 $2');

function parseMove(token: string): [string, string] {
  const [qty, id] = token.trim().split(' ');
  return [id, spaced(qty)];
}

/** El texto original de un WOD a partir de sus líneas (se rehace si hay que cambiar un movimiento por una molestia). */
export function seasonWodText(header: string, lines: [string, string][], cap: number): string {
  const ladder = LADDER.test(header);
  const body = lines.map(([id, qty]) => {
    // En una escalera las repeticiones van en la cabecera; solo se repite la unidad si no son repeticiones.
    const amount = ladder ? (qty.endsWith('cal') ? 'Calorie ' : '') : `${qty} `;
    return `• ${amount}${ENGLISH[id] ?? id}`;
  });
  return [`${header}:`, ...body, ...(cap > 0 ? [`Time cap: ${cap} min`] : [])].join('\n');
}

function build(id: string, week: number, [header, , cap, moves]: Row): SeasonWod {
  const lines = moves.split(',').map(parseMove);
  return { id, week, cap, date: '', header, scoreType: 'rounds+reps', lines, original: seasonWodText(header, lines, cap) };
}

/**
 * GHD y muscle-up: cuántos en toda la sesión, escalón a escalón. Van en una pieza corta aparte, y la cantidad sale de lo que vengas haciendo
 * (ver `engine/seasonGymDose.ts`), empezando por abajo.
 */
export const GYM_DOSES: Record<string, number[]> = {
  'ghd-situp': [20, 24, 28, 32, 36, 40],
  'bar-muscle-up': [5, 6, 7, 8, 9, 10],
};

const easyByWeek: Record<number, SeasonWod> = {};
for (let n = 2; n <= 24; n++) easyByWeek[n] = build(`t27-${n}-jue`, n, EASY[n % EASY.length]);

/** El aeróbico suave del jueves de la semana `week` (2-24); `null` en tests y cierre. */
export function seasonEasyAt(week: number): SeasonWod | null {
  return easyByWeek[week] ?? null;
}

export const SEASON_WODS: SeasonWod[] = Object.values(easyByWeek);
