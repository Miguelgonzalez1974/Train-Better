import type { BenchmarkWorkout } from './types';

/**
 * WODs que el atleta pasó en un documento propio (30 dic 2026); los que ya estaban en la biblioteca no se repiten. Cargas en kg, las de
 * hombre del documento (el coach calcula la tuya). La carrera («shuttle run») va en bici: rodilla.
 */
const wod = (id: string, name: string, format: string, movements: string[], scoreType: BenchmarkWorkout['scoreType'], length: 'corto' | 'medio' | 'largo' | 'muy-largo', timeCapMinutes?: number): BenchmarkWorkout => ({
  id: `file-${id}`,
  name,
  category: 'custom',
  format,
  movements,
  scoreType,
  tags: ['fichero', length],
  // Revisados a mano: el texto lleva el WOD entero aunque no todas las líneas traigan cifra (estaciones a máximo por minuto).
  reviewed: true,
  ...(timeCapMinutes ? { timeCapMinutes } : {}),
});

export const fileWods: BenchmarkWorkout[] = [
  wod('dl-burpee-c2b', 'Peso muerto y chest-to-bar', 'EMOM 20 min, alternando cada minuto: 7 Deadlift (102 kg), 8 Lateral Burpee Over Bar, 7 Chest-to-Bar Pull-Up, 8 Lateral Burpee Over Bar', ['deadlift', 'lateral-burpee', 'chest-to-bar-pull-up'], 'reps', 'largo'),
  wod('snatch-bike-hspu', 'Snatch, bici y pino', '3 rondas for time: 30 Alternating Dumbbell Snatch (22,5 kg), 20 cal Assault Bike, 10 Handstand Push-Up', ['dumbbell-snatch', 'air-bike', 'handstand-push-up'], 'time', 'medio', 18),
  wod('ski-clean-wall-walk', 'Ski, hang clean y wall walk', 'For time: 30 cal Ski Erg, 20 Hang Power Clean (43 kg), 10 Wall Walk, 20 Hang Power Clean (43 kg), 30 cal Ski Erg', ['ski-erg', 'hang-power-clean', 'wall-walk'], 'time', 'medio', 15),
  wod('row-db-bench', 'Remo y press con mancuernas', '5 rondas for time: 300 m Row, 12 Dumbbell Bench Press (32,5 kg)', ['row', 'dumbbell-bench-press'], 'time', 'medio'),
  wod('stations-carry-jerk', 'Estaciones: bici, carry y jerk', '4 rondas, 1 min por estación (máximo de cada una): Assault Bike (calorías), Dumbbell Farmer Carry (22,5 kg), Dumbbell Push Jerk (22,5 kg); 1 min de descanso entre rondas', ['air-bike', 'farmers-carry', 'dumbbell-push-jerk'], 'reps', 'medio'),
  wod('wallball-row-ttb', '30 minutos: wall ball y remo', '30 min AMRAP: primero 80 Wall Ball (9 kg), 50 cal Row, 30 Toes-to-Bar; con el tiempo que quede, rondas de: 300 m Row, 30 Double Under, 20 AbMat Sit-up, 20 Kettlebell Swing (24 kg)', ['wall-ball', 'row', 'toes-to-bar', 'double-under', 'abmat-situp', 'kettlebell-swing-american'], 'reps', 'muy-largo', 30),
  wod('row-db-front-squat', 'Remo, front squat y cajón', 'For time: 500 m Row, 4 rondas de 12 Dumbbell Front Squat (22,5 kg) y 15 Box Jump (60 cm), 500 m Row', ['row', 'dumbbell-front-squat', 'box-jump'], 'time', 'medio', 18),
  wod('bike-hspu-clean-jerk', 'Bici, pino y clean & jerk', 'AMRAP 12 min: 12 cal Assault Bike, 6 Handstand Push-Up, 3 Power Clean & Jerk (84 kg)', ['air-bike', 'handstand-push-up', 'power-clean-and-jerk'], 'rounds+reps', 'medio'),
  wod('wall-walk-bike-press', 'Wall walk, bici y press', 'AMRAP 18 min: 4 Wall Walk, 600 m Assault Bike, 8 Strict Press (43 kg), 10 Push-Up', ['wall-walk', 'air-bike', 'strict-press', 'push-up'], 'rounds+reps', 'largo'),
  wod('minuto-thruster-curl', 'Un minuto: thruster y curl', '3 rondas, 1 min por estación (máximo de cada una): Assault Bike (calorías), Thruster (20 kg), Bicep Curl (20 kg), GHD Sit-up; 1 min de descanso entre rondas', ['air-bike', 'thruster', 'bicep-curl', 'ghd-situp'], 'reps', 'medio'),
  wod('ladder-clean-jerk-ttb', 'Escalera clean & jerk y T2B', '3-6-9-12-9-6-3 reps for time: Dumbbell Hang Clean and Jerk (22,5 kg), Toes-to-Bar', ['dumbbell-clean-and-jerk', 'toes-to-bar'], 'time', 'corto'),
  wod('row-bench-ladder', 'Remo y press en escalera', '10 rondas for time: 10 cal Row, 10-9-8-7-6-5-4-3-2-1 Bench Press (tu peso corporal)', ['row', 'bench-press'], 'time', 'medio'),
  wod('amrap3-push-press', 'Cinco bloques de push press', '5 rondas de AMRAP 3 min con 1 min de descanso entre rondas (cada ronda empieza de cero): 9 Push Press (43 kg), 7 Pull-Up, 5 Burpee Box Jump Over', ['push-press', 'kipping-pull-up', 'burpee-box-jump-over'], 'rounds+reps', 'largo'),
  wod('hang-clean-hrpu', 'Hang clean, cajón y flexiones', '4 rondas for time: 10 Hang Clean (43 kg), 12 Box Jump (60 cm), 14 Hand-Release Push-Up, 16 cal Assault Bike', ['hang-clean', 'box-jump', 'hand-release-push-up', 'air-bike'], 'time', 'medio'),
  wod('db-snatch-pull-ups', 'Snatch a un brazo y dominadas', 'AMRAP 8 min: 8 Dumbbell Power Snatch brazo derecho (22,5 kg), 8 Pull-Up, 8 Dumbbell Power Snatch brazo izquierdo (22,5 kg), 8 Push-Up', ['dumbbell-power-snatch', 'kipping-pull-up', 'push-up'], 'rounds+reps', 'corto'),
  wod('150-thruster-step-up', '150 thrusters y 150 subidas', 'For time, reparte las repeticiones como quieras: 150 Thruster (20 kg), 150 Step-Up con la barra atrás (20 kg, cajón de 50 cm)', ['thruster', 'step-up'], 'time', 'largo'),
  wod('pull-up-dl-hspu', 'Dominadas, peso muerto y pino', '3 rondas for time: 30 Pull-Up, 20 Deadlift (tu peso corporal), 10 Handstand Push-Up (aparte, como core: 20 Toes-to-Bar estrictos)', ['kipping-pull-up', 'deadlift', 'handstand-push-up'], 'time', 'medio'),
  wod('situp-kb-wallball', 'Abdominales, swing y wall ball', '3 rondas for time: 30 AbMat Sit-up, 15 Kettlebell Swing (32 kg), 30 Wall Ball (9 kg)', ['abmat-situp', 'kettlebell-swing-american', 'wall-ball'], 'time', 'medio'),
];
