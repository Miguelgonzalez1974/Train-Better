/**
 * Los WOD escritos de la «Temporada 2027», uno por día de entreno de las semanas 2 a 24. Cada uno está pensado contra lo que ese día
 * lleva de fuerza y oly:
 *  · lunes (sentadilla + snatch después): tirón, core y motor; sin sentadilla con carga ni snatch con barra.
 *  · martes (banca + clean & jerk después): piernas y motor; sin empujes por encima de la cabeza ni cargadas.
 *  · miércoles (press + snatch después): sin peso muerto (se guarda para el viernes) ni más empuje vertical.
 *  · viernes (peso muerto + snatch y clean & jerk): corto, sin bisagra.
 *  · sábado (front squat): el largo de la semana, sin sentadilla.
 * GHD sit-ups los lunes y muscle-ups (sueltos) los martes, con una dosis que sube según cómo los hagas (`GYM_DOSES`); tope de
 * toes-to-bar y dominadas por sesión (ver los test).
 * El tiempo va de largo en la base a corto en el pico. Mismo formato que la biblioteca de WODs, para que valgan el reloj, la
 * explicación y los kilos.
 */

import type { LibraryWod } from './libraryWods';

/** [cabecera, objetivo, tope en minutos (0 = sin tope), «cantidad movimiento, …»] */
type Row = [header: string, goal: string, cap: number, moves: string];

/** lunes, martes, miércoles, viernes, sábado */
type Week = [Row, Row, Row, Row, Row];

const WEEKS: Record<number, Week> = {
  // Base: motor y volumen, ritmo sostenible.
  2: [
    ['18 min AMRAP', '4-5 rounds.', 0, '500m row, 12 kettlebell-swing-american, 8 chest-to-bar-pull-up, x ghd-situp'],
    ['5 rounds for time', '14-17 min.', 21, '400m run, x bar-muscle-up, 40 double-under'],
    ['15 min AMRAP', '5-6 rounds.', 0, '8 toes-to-bar, 15 wall-ball, 200m run'],
    ['4 rounds for time', '11-13 min.', 17, '15cal air-bike, 12 push-up, 15 air-squat'],
    ['For time', '20-24 min.', 28, '1000m row, 50 abmat-situp, 40 dumbbell-snatch, 30 burpee, 800m run'],
  ],
  3: [
    ['5 rounds for time', '17-20 min.', 24, '500m row, 10 dumbbell-snatch, 10 chest-to-bar-pull-up, x ghd-situp'],
    ['20 min AMRAP', '4-5 rounds.', 0, '300m run, 12 wall-ball, x bar-muscle-up, 30 double-under'],
    ['4 rounds for time', '13-16 min.', 20, '400m run, 15 kettlebell-swing-russian, 10 toes-to-bar'],
    ['12 min AMRAP', '6-7 rounds.', 0, '10cal air-bike, 8 burpee, 30 double-under'],
    ['25 min AMRAP', '4-5 rounds.', 0, '600m run, 20 abmat-situp, 15 kettlebell-swing-american, 10 chest-to-bar-pull-up'],
  ],
  4: [
    ['16 min alternating EMOM', '', 0, '12cal row, x ghd-situp, 10 burpee, 14 kettlebell-swing-american'],
    ['3 rounds for time', '14-17 min.', 21, '800m run, x bar-muscle-up, 20 box-jump-over, 50 double-under'],
    ['21-15-9 reps for time', '9-12 min.', 16, '21-15-9 wall-ball, 21-15-9 chest-to-bar-pull-up, 21-15-9 kettlebell-swing-russian'],
    ['5 rounds for time', '12-15 min.', 19, '12cal air-bike, 10 hand-release-push-up, 15 air-squat'],
    ['For time', '22-26 min.', 30, '50cal row, 40 box-jump-over, 30 dumbbell-snatch, 20 chest-to-bar-pull-up, 30 dumbbell-snatch, 40 box-jump-over, 50cal air-bike'],
  ],
  5: [
    ['14 min AMRAP', '5-6 rounds.', 0, '15cal row, 10 bar-facing-burpee, x ghd-situp'],
    ['4 rounds for time', '15-18 min.', 22, '400m run, 20 wall-ball, x bar-muscle-up, 40 double-under'],
    ['18 min AMRAP', '6-7 rounds.', 0, '200m run, 12 kettlebell-swing-american, 6 toes-to-bar'],
    ['15 min alternating EMOM', '', 0, '12cal air-bike, 10 dumbbell-thruster, 40 double-under'],
    ['6 rounds for time', '24-27 min.', 32, '400m run, 15cal row, 12 dumbbell-hang-clean, 10 push-up'],
  ],
  6: [
    ['4 rounds for time', '15-18 min.', 22, '25cal air-bike, x ghd-situp, 16 dumbbell-snatch'],
    ['12 min AMRAP', '4-5 rounds.', 0, '200m run, x bar-muscle-up, 10 burpee-box-jump-over'],
    ['5 rounds for time', '14-17 min.', 21, '300m run, 15 wall-ball, 7 chest-to-bar-pull-up'],
    ['10 min AMRAP', '6-7 rounds.', 0, '6 thruster, 6 bar-facing-burpee, 30 double-under'],
    ['28 min AMRAP', '4-5 rounds.', 0, '800m run, 20 kettlebell-swing-american, 15 box-jump-over, 10 chest-to-bar-pull-up'],
  ],
  // Técnica: tiempos medios, ritmo fuerte y constante.
  8: [
    ['5 rounds for time', '13-16 min.', 20, '400m row, 12 lateral-burpee, x ghd-situp'],
    ['3 rounds for time', '7-9 min.', 13, '15 wall-ball, 15 box-jump-over, x bar-muscle-up'],
    ['12 min AMRAP', '5-6 rounds.', 0, '10 dumbbell-snatch, 8 chest-to-bar-pull-up, 200m run'],
    ['4 rounds for time', '10-12 min.', 16, '50 double-under, 12 hand-release-push-up, 12cal air-bike'],
    ['For time', '20-24 min.', 28, '1600m run, 50 kettlebell-swing-american, 40 toes-to-bar, 30 burpee, 1000m row'],
  ],
  9: [
    ['16 min alternating EMOM', '', 0, '15cal air-bike, 8 chest-to-bar-pull-up, 12 burpee, x ghd-situp'],
    ['4 rounds for time', '13-16 min.', 20, '500m row, 15 box-jump-over, x bar-muscle-up, 40 double-under'],
    ['14 min AMRAP', '5-6 rounds.', 0, '8 toes-to-bar, 12 wall-ball, 200m run'],
    ['15-12-9 reps for time', '7-9 min.', 13, '15-12-9 thruster, 15-12-9 bar-facing-burpee'],
    ['5 rounds for time', '22-25 min.', 30, '600m run, 16 dumbbell-snatch, 10 chest-to-bar-pull-up'],
  ],
  10: [
    ['3 rounds for time', '13-16 min.', 20, '500m row, 21 kettlebell-swing-american, 12 chest-to-bar-pull-up, x ghd-situp'],
    ['18 min AMRAP', '4-5 rounds.', 0, '400m run, 10 burpee-box-jump-over, x bar-muscle-up, 40 double-under'],
    ['4 rounds for time', '11-13 min.', 17, '20 wall-ball, 10 toes-to-bar, 15cal row'],
    ['12 min alternating EMOM', '', 0, '12cal air-bike, 10 push-up, 40 double-under'],
    ['For time', '18-22 min.', 26, '40cal row, 40 lateral-burpee, 40 dumbbell-snatch, 40 box-jump-over, 40cal air-bike'],
  ],
  11: [
    ['10 min AMRAP', '4-5 rounds.', 0, '12cal row, 12 lateral-burpee, x ghd-situp'],
    ['5 rounds for time', '14-17 min.', 21, '300m run, 15 wall-ball, x bar-muscle-up, 10 box-jump-over'],
    ['21-15-9 reps for time', '8-10 min.', 14, '21-15-9 kettlebell-swing-american, 21-15-9 chest-to-bar-pull-up'],
    ['6 rounds for time', '11-13 min.', 17, '10cal air-bike, 30 double-under, 6 thruster'],
    ['24 min AMRAP', '4-5 rounds.', 0, '800m run, 30 abmat-situp, 20 dumbbell-snatch, 10 burpee'],
  ],
  // Fuerza: WOD más cortos para no comerse las series pesadas.
  13: [
    ['12 min AMRAP', '5-6 rounds.', 0, '12cal row, 8 chest-to-bar-pull-up, x ghd-situp'],
    ['3 rounds for time', '10-12 min.', 16, '400m run, 20 wall-ball, x bar-muscle-up, 40 double-under'],
    ['10 min alternating EMOM', '', 0, '10 toes-to-bar, 12 kettlebell-swing-american'],
    ['21-15-9 reps for time', '6-8 min.', 12, '21-15-9cal air-bike, 21-15-9 hand-release-push-up'],
    ['4 rounds for time', '18-21 min.', 26, '500m row, 12 dumbbell-hang-clean, 12 bar-facing-burpee, 200m run'],
  ],
  14: [
    ['5 rounds for time', '11-13 min.', 17, '12cal air-bike, 10 burpee, x ghd-situp'],
    ['14 min AMRAP', '5-6 rounds.', 0, '300m run, 12 wall-ball, x bar-muscle-up, 30 double-under'],
    ['4 rounds for time', '9-12 min.', 15, '15 wall-ball, 10 chest-to-bar-pull-up, 200m run'],
    ['12 min AMRAP', '5-6 rounds.', 0, '3 wall-walk, 10cal air-bike, 30 double-under'],
    ['For time', '16-19 min.', 23, '60cal row, 50 box-jump-over, 40 toes-to-bar, 30 dumbbell-snatch'],
  ],
  15: [
    ['15 min alternating EMOM', '', 0, '12cal row, 10 dumbbell-snatch, x ghd-situp'],
    ['3 rounds for time', '7-9 min.', 13, '18 box-jump-over, 15 wall-ball, x bar-muscle-up'],
    ['11 min AMRAP', '5-6 rounds.', 0, '8 chest-to-bar-pull-up, 10 kettlebell-swing-american, 200m run'],
    ['5 rounds for time', '10-12 min.', 16, '40 double-under, 10 push-up, 6 thruster'],
    ['3 rounds for time', '17-20 min.', 24, '800m run, 30 kettlebell-swing-american, 12 chest-to-bar-pull-up'],
  ],
  16: [
    ['8 min AMRAP', '3-4 rounds.', 0, '10 burpee, 10cal air-bike, x ghd-situp'],
    ['5 rounds for time', '10-12 min.', 16, '200m run, 12 wall-ball, x bar-muscle-up, 30 double-under'],
    ['12 min alternating EMOM', '', 0, '12cal row, 8 toes-to-bar, 12 box-jump-over'],
    ['15-12-9 reps for time', '7-9 min.', 13, '15-12-9 dumbbell-thruster, 15-12-9 bar-facing-burpee'],
    ['20 min AMRAP', '5-6 rounds.', 0, '400m run, 10 dumbbell-snatch, 8 chest-to-bar-pull-up'],
  ],
  // Pico: cortos y a tope, como en competición.
  18: [
    ['3 rounds for time', '8-10 min.', 14, '500m row, 12 burpee, x ghd-situp'],
    ['10 min AMRAP', '4-5 rounds.', 0, '12 wall-ball, x bar-muscle-up, 200m run'],
    ['21-15-9 reps for time', '6-8 min.', 12, '21-15-9 kettlebell-swing-american, 21-15-9 toes-to-bar'],
    ['10 min alternating EMOM', '', 0, '12cal air-bike, 8 hand-release-push-up'],
    ['For time', '12-15 min.', 19, '400m run, 40 dumbbell-snatch, 30 chest-to-bar-pull-up, 20 bar-facing-burpee, 400m run'],
  ],
  19: [
    ['3 rounds for time', '7-9 min.', 13, '18cal row, 12 chest-to-bar-pull-up, x ghd-situp'],
    ['4 rounds for time', '9-11 min.', 15, '300m run, 15 box-jump-over, x bar-muscle-up, 30 double-under'],
    ['9 min AMRAP', '4-5 rounds.', 0, '7 toes-to-bar, 10 wall-ball, 200m run'],
    ['4 rounds for time', '7-9 min.', 13, '9 thruster, 9 lateral-burpee'],
    ['18 min AMRAP', '4-5 rounds.', 0, '600m run, 12 kettlebell-swing-american, 9 chest-to-bar-pull-up, 6 burpee-box-jump-over'],
  ],
  20: [
    ['12 min alternating EMOM', '', 0, '14cal air-bike, 10 bar-facing-burpee, x ghd-situp'],
    ['3 rounds for time', '5-7 min.', 11, '12 wall-ball, 12 box-jump-over, x bar-muscle-up'],
    ['3 rounds for time', '8-10 min.', 14, '400m run, 12 chest-to-bar-pull-up, 15 kettlebell-swing-american'],
    ['8 min AMRAP', '4-5 rounds.', 0, '8cal air-bike, 8 push-up, 30 double-under'],
    ['For time', '13-16 min.', 20, '1000m row, 30 burpee, 30 toes-to-bar, 800m run'],
  ],
  22: [
    ['7 min AMRAP', '3-4 rounds.', 0, '10cal row, 7 chest-to-bar-pull-up, x ghd-situp'],
    ['3 rounds for time', '7-9 min.', 13, '400m run, 15 wall-ball, x bar-muscle-up'],
    ['8 min alternating EMOM', '', 0, '8 toes-to-bar, 10cal row'],
    ['15-12-9 reps for time', '5-7 min.', 11, '15-12-9cal air-bike, 15-12-9 hand-release-push-up'],
    ['5 rounds for time', '12-15 min.', 19, '400m run, 8 dumbbell-snatch, 6 chest-to-bar-pull-up'],
  ],
  23: [
    ['3 rounds for time', '6-8 min.', 12, '15cal air-bike, x ghd-situp'],
    ['6 min AMRAP', '3-4 rounds.', 0, '10 box-jump-over, x bar-muscle-up, 200m run'],
    ['12-9-6 reps for time', '4-6 min.', 10, '12-9-6 kettlebell-swing-american, 12-9-6 chest-to-bar-pull-up'],
    ['8 min alternating EMOM', '', 0, '8 push-up, 30 double-under'],
    ['12 min AMRAP', '4-5 rounds.', 0, '300m run, 10 kettlebell-swing-american, 8 burpee'],
  ],
};

/** Semanas de descarga (7, 12, 17, 21 y 24): dos juegos que se alternan, fáciles y cortos. */
const DELOAD: [Week, Week] = [
  [
    ['12 min AMRAP', '4-5 rounds.', 0, '12cal row, 6 chest-to-bar-pull-up, 8 burpee'],
    ['3 rounds for time', '9-11 min.', 15, '300m run, 30 double-under, 10 box-jump-over'],
    ['10 min AMRAP', '4-5 rounds.', 0, '200m run, 10 kettlebell-swing-russian, 6 toes-to-bar'],
    ['12 min alternating EMOM', '', 0, '10cal air-bike, 8 push-up, 12 air-squat'],
    ['3 rounds for time', '13-16 min.', 20, '600m run, 15cal row, 15 abmat-situp'],
  ],
  [
    ['3 rounds for time', '9-11 min.', 15, '400m row, 10 dumbbell-snatch, 8 toes-to-bar'],
    ['10 min AMRAP', '4-5 rounds.', 0, '10 wall-ball, 30 double-under, 8cal air-bike'],
    ['12 min alternating EMOM', '', 0, '10cal row, 8 chest-to-bar-pull-up, 10 box-jump-over'],
    ['8 min AMRAP', '4-5 rounds.', 0, '8cal air-bike, 8 hand-release-push-up, 10 air-squat'],
    ['20 min AMRAP', '4-5 rounds.', 0, '500m row, 10 kettlebell-swing-american, 200m run'],
  ],
];
const DELOAD_WEEKS: Record<number, 0 | 1> = { 7: 0, 12: 1, 17: 0, 21: 1, 24: 0 };

/** El jueves: 45 minutos suaves, conversando. Se van turnando. */
const EASY: Row[] = [
  ['45 min AMRAP', '', 0, '500m row, 400m run, 15 abmat-situp, 40m farmers-carry'],
  ['45 min AMRAP', '', 0, '15cal air-bike, 400m run, 10 v-up, 40m farmers-carry'],
  ['45 min AMRAP', '', 0, '500m row, 15cal air-bike, 30 double-under, 15 abmat-situp'],
  ['45 min AMRAP', '', 0, '400m run, 500m row, 10 push-up, 20 abmat-situp'],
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

function build(id: string, week: number, [header, goal, cap, moves]: Row): SeasonWod {
  const parsed = moves.split(',').map(parseMove);
  const rounds = roundsOf(header, goal, parsed.length);
  const lines = parsed.map(([id, qty]): [string, string] => (qty === 'x' ? [id, String(gymPerRound(GYM_DOSES[id][0], rounds, GYM_MAX[id]))] : [id, qty]));
  return {
    id,
    week,
    cap,
    date: '',
    header,
    scoreType: /AMRAP/.test(header) ? 'rounds+reps' : /EMOM/.test(header) ? 'reps' : 'time',
    ...(goal ? { goal } : {}),
    lines,
    original: seasonWodText(header, lines, cap),
  };
}

/**
 * GHD y muscle-up: cuántos en toda la sesión, escalón a escalón. No van escritos en el WOD (la «x»): la cantidad sale de lo que vengas haciendo
 * (ver `engine/seasonGymDose.ts`), empezando por abajo.
 */
export const GYM_DOSES: Record<string, number[]> = {
  'ghd-situp': [20, 24, 28, 32, 36, 40],
  'bar-muscle-up': [5, 6, 7, 8, 9, 10],
};
/** Ni con el redondeo por ronda se pasa de aquí. */
export const GYM_MAX: Record<string, number> = { 'ghd-situp': 45, 'bar-muscle-up': 10 };

/** Las vueltas que se dan a la lista: las de la cabecera, las del objetivo alto en un AMRAP o las del EMOM. */
export function roundsOf(header: string, goal: string | undefined, lines: number): number {
  if (/AMRAP/.test(header)) return Number(/(\d+) rounds/.exec(goal ?? '')?.[1] ?? 1);
  if (/EMOM/.test(header)) return Math.round(Number(/^(\d+)/.exec(header)?.[1] ?? 0) / lines) || 1;
  return Number(/^(\d+) rounds/.exec(header)?.[1] ?? 1);
}

/** Cuántos por ronda para que en toda la sesión salgan (como mucho `max`) los de la dosis. */
export function gymPerRound(total: number, rounds: number, max: number): number {
  let per = Math.max(1, Math.round(total / rounds));
  while (per > 1 && per * rounds > max) per--;
  return per;
}

const DAY_KEYS = ['lun', 'mar', 'mie', 'vie', 'sab'] as const;
/** Lunes = 0. El jueves (3) va aparte. */
const SLOT_OF_WEEKDAY: Record<number, number> = { 0: 0, 1: 1, 2: 2, 4: 3, 5: 4 };

const byWeek: Record<number, SeasonWod[]> = {};
for (const [n, week] of Object.entries(WEEKS)) byWeek[Number(n)] = week.map((row, i) => build(`t27-${n}-${DAY_KEYS[i]}`, Number(n), row));
for (const [n, set] of Object.entries(DELOAD_WEEKS)) byWeek[Number(n)] = DELOAD[set].map((row, i) => build(`t27-${n}-${DAY_KEYS[i]}`, Number(n), row));

const easyByWeek: Record<number, SeasonWod> = {};
for (let n = 2; n <= 24; n++) easyByWeek[n] = build(`t27-${n}-jue`, n, EASY[n % EASY.length]);

/** El WOD escrito para la semana `week` (2-24) y el día `weekday` (0 = lunes); `null` en tests, cierre y domingo. */
export function seasonWodAt(week: number, weekday: number): SeasonWod | null {
  if (weekday === 3) return easyByWeek[week] ?? null;
  const slot = SLOT_OF_WEEKDAY[weekday];
  return slot === undefined ? null : byWeek[week]?.[slot] ?? null;
}

export const SEASON_WODS: SeasonWod[] = [...Object.values(byWeek).flat(), ...Object.values(easyByWeek)];
