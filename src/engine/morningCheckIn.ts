import type { DayLightColor, HabitTag, PainFlag, ReadinessCheck, SoreLevelNum, SoreZoneId } from '../data/athlete/types';
import { checkFromQuickAnswer, type CheckInOverall } from './readiness';
import { PAIN_AREA_AVOID_TEXT, PAIN_AREA_LABEL, type PainFollowUp } from './painFlags';
import { HRV_PROVISIONAL_MIN, VS_WORD, type HrvPart } from './hrv';
import type { SimulacroResult } from './taperPlan';
import type { LearnedShift } from './readinessLearning';
import type { MovementPattern } from '../data/movements/types';
import { HABIT_LABEL } from './habits';

/**
 * Lógica de la tarjeta de la mañana: cómo sus respuestas (Bien/Normal/Mal, sueño, agujetas por zona, estrés, motivación,
 * pulso) se convierten en el check-in de 4 ejes que ya entiende el motor, qué agujetas tocan qué roles del accesorio, y
 * la lista honesta de "qué cambia hoy" frente a "solo lo apunto".
 */

/** Zona de la silueta agrupada por músculo (izquierda y derecha cuentan igual para el motor). */
export type SoreArea = 'cuello' | 'hombro' | 'codo' | 'lumbar' | 'cadera' | 'muslo' | 'gemelo';

export const SORE_ZONE_AREA: Record<SoreZoneId, SoreArea> = {
  cuello: 'cuello',
  'hombro-i': 'hombro',
  'hombro-d': 'hombro',
  'codo-i': 'codo',
  'codo-d': 'codo',
  lumbar: 'lumbar',
  'cadera-i': 'cadera',
  'cadera-d': 'cadera',
  'muslo-i': 'muslo',
  'muslo-d': 'muslo',
  'gemelo-i': 'gemelo',
  'gemelo-d': 'gemelo',
};

export const SORE_ZONE_LABEL: Record<SoreZoneId, string> = {
  cuello: 'Cuello',
  'hombro-i': 'Hombro izq.',
  'hombro-d': 'Hombro der.',
  'codo-i': 'Codo izq.',
  'codo-d': 'Codo der.',
  lumbar: 'Zona lumbar',
  'cadera-i': 'Cadera izq.',
  'cadera-d': 'Cadera der.',
  'muslo-i': 'Muslo izq.',
  'muslo-d': 'Muslo der.',
  'gemelo-i': 'Gemelo izq.',
  'gemelo-d': 'Gemelo der.',
};

/** Roles del accesorio (ver `generateSession`): pierna unilateral, salto, cadena posterior, empujes y tirones. */
export type SoreRole = 'unilateralLeg' | 'plyo' | 'posterior' | 'hPush' | 'vPush' | 'hPull' | 'vPull';

const UPPER_ROLES: SoreRole[] = ['hPush', 'vPush', 'hPull', 'vPull'];

/** Qué roles del accesorio carga cada músculo: si está con agujetas, ese rol se recorta o se cambia hoy. */
const SORE_AREA_ROLES: Record<SoreArea, SoreRole[]> = {
  cuello: UPPER_ROLES,
  hombro: UPPER_ROLES,
  codo: UPPER_ROLES,
  lumbar: ['posterior', 'unilateralLeg', 'plyo'],
  cadera: ['posterior', 'unilateralLeg', 'plyo'],
  muslo: ['unilateralLeg', 'plyo', 'posterior'],
  gemelo: ['plyo', 'unilateralLeg'],
};

/** Cómo se llama en los avisos el trabajo que recorta cada músculo. */
const SORE_AREA_TEXT: Record<SoreArea, string> = {
  cuello: 'empuje y tirón',
  hombro: 'empuje y tirón',
  codo: 'empuje y tirón',
  lumbar: 'bisagra y piernas',
  cadera: 'bisagra y piernas',
  muslo: 'piernas',
  gemelo: 'piernas',
};

/** Qué patrones de movimiento carga cada músculo: con agujetas FUERTES, el WOD los evita y la fuerza de ese patrón recorta una serie. */
const SORE_AREA_PATTERNS: Record<SoreArea, MovementPattern[]> = {
  cuello: [],
  hombro: ['verticalPush', 'verticalPull', 'olyLift'],
  codo: ['horizontalPush', 'horizontalPull', 'gymnastics'],
  lumbar: ['hinge', 'olyLift', 'carry'],
  cadera: ['hinge', 'squat', 'lunge'],
  muslo: ['squat', 'lunge', 'jump'],
  gemelo: ['jump', 'impact'],
};

/** Los patrones de movimiento con agujetas FUERTES hoy (las leves no cuentan aquí: solo recortan el accesorio). */
export function soreStrongPatterns(zones: ReadinessCheck['soreZones']): Set<MovementPattern> {
  const out = new Set<MovementPattern>();
  for (const [id, level] of Object.entries(zones ?? {}) as [SoreZoneId, SoreLevelNum | undefined][]) {
    if (level !== 2) continue;
    for (const p of SORE_AREA_PATTERNS[SORE_ZONE_AREA[id]]) out.add(p);
  }
  return out;
}

/** El nivel de agujetas más alto que pesa sobre cada rol del accesorio (1 = leves, 2 = fuertes); sin entrada = sin agujetas. */
export function soreRoleLevels(zones: ReadinessCheck['soreZones']): Partial<Record<SoreRole, SoreLevelNum>> {
  const out: Partial<Record<SoreRole, SoreLevelNum>> = {};
  for (const [id, level] of Object.entries(zones ?? {}) as [SoreZoneId, SoreLevelNum | undefined][]) {
    if (!level) continue;
    for (const role of SORE_AREA_ROLES[SORE_ZONE_AREA[id]]) {
      if ((out[role] ?? 0) < level) out[role] = level;
    }
  }
  return out;
}

/** Las agujetas agrupadas por el trabajo que recortan ("piernas", "empuje y tirón"…), con su nivel más alto. */
export function soreSummary(zones: ReadinessCheck['soreZones']): { text: string; level: SoreLevelNum }[] {
  const byText = new Map<string, SoreLevelNum>();
  for (const [id, level] of Object.entries(zones ?? {}) as [SoreZoneId, SoreLevelNum | undefined][]) {
    if (!level) continue;
    const text = SORE_AREA_TEXT[SORE_ZONE_AREA[id]];
    if ((byText.get(text) ?? 0) < level) byText.set(text, level);
  }
  return [...byText].map(([text, level]) => ({ text, level }));
}

export interface CardAnswers {
  overall: CheckInOverall | null;
  hours?: number;
  /** 1–5. */
  quality?: number;
  /** 0–4. */
  stress?: number;
  /** 0–4. */
  motivation?: number;
  /** Energía general, 0–4. */
  energy?: number;
  /** Lo que marcaste de ayer y de anoche (alcohol, cena tarde, viaje…): solo se apunta, para que el coach aprenda qué te afecta. */
  habits?: HabitTag[];
  soreZones?: Partial<Record<SoreZoneId, SoreLevelNum>>;
  restingHr?: number;
  /** rMSSD de la medición de la mañana, en ms. */
  hrv?: number;
  /** HRV y pulso vienen de la pulsera. */
  hrvSource?: 'pulsera';
}

/** True si la tarjeta lleva alguna respuesta (si no, no hay nada que guardar). */
export function hasAnyAnswer(a: CardAnswers): boolean {
  return (
    a.overall !== null ||
    a.hours !== undefined ||
    a.quality !== undefined ||
    a.stress !== undefined ||
    a.motivation !== undefined ||
    a.energy !== undefined ||
    (a.habits?.length ?? 0) > 0 ||
    a.restingHr !== undefined ||
    a.hrv !== undefined ||
    Object.keys(a.soreZones ?? {}).length > 0
  );
}

type Sleep = ReadinessCheck['sleep'];
const SLEEP_RANK: Record<Sleep, number> = { mal: 0, regular: 1, bien: 2 };

/** El eje «sueño» del check-in a partir de las horas y la calidad: manda la peor de las dos; null si no hay ninguna. */
export function sleepLevelOf(hours: number | undefined, quality: number | undefined): ReadinessCheck['sleep'] | null {
  const candidates: Sleep[] = [];
  if (hours !== undefined) candidates.push(hours < 6 ? 'mal' : hours < 7 ? 'regular' : 'bien');
  if (quality !== undefined) candidates.push(quality <= 2 ? 'mal' : quality === 3 ? 'regular' : 'bien');
  return candidates.length > 0 ? candidates.reduce((worst, s) => (SLEEP_RANK[s] < SLEEP_RANK[worst] ? s : worst)) : null;
}

/**
 * Convierte las respuestas de la tarjeta en el check-in de 4 ejes que ya usa el motor. Lo que contestas manda; lo que dejas
 * sin contestar sale del "Bien / Normal / Mal" de arriba y, sin él, queda neutro (ni suma ni resta). Atajo: solo "Bien" =
 * todo a favor, igual que el check-in rápido de siempre.
 *  - Sueño: las horas (menos de 6 mal, menos de 7 regular) y la calidad (≤2 mal, 3 regular); si das las dos, manda la peor.
 *  - Agujetas: alguna fuerte, o tres o más zonas, es "alto"; cualquier otra marcada es "leve"; ninguna marcada es "ninguno".
 *  - Estrés y motivación: los 5 tramos se agrupan en bajo/medio/alto y baja/normal/alta.
 */
export function checkFromCard(dateIso: string, a: CardAnswers): ReadinessCheck {
  const base = a.overall ? checkFromQuickAnswer(dateIso, a.overall, []) : null;
  const zones = Object.entries(a.soreZones ?? {}).filter(([, level]) => level) as [SoreZoneId, SoreLevelNum][];

  const sleep: Sleep = sleepLevelOf(a.hours, a.quality) ?? base?.sleep ?? 'regular';

  const soreness: ReadinessCheck['soreness'] =
    zones.length > 0
      ? zones.some(([, level]) => level === 2) || zones.length >= 3
        ? 'alto'
        : 'leve'
      : (base?.soreness ?? 'ninguno');
  const stress: ReadinessCheck['stress'] = a.stress !== undefined ? (a.stress <= 1 ? 'bajo' : a.stress === 2 ? 'medio' : 'alto') : (base?.stress ?? 'medio');
  const motivationFrom = (level: number): ReadinessCheck['motivation'] => (level <= 1 ? 'baja' : level === 2 ? 'normal' : 'alta');
  const MOTIVATION_RANK = { baja: 0, normal: 1, alta: 2 } as const;
  // La motivación y la energía miden lo mismo desde dos lados: si das las dos, manda la peor.
  const motivationCandidates = [a.motivation, a.energy].filter((v): v is number => v !== undefined).map(motivationFrom);
  const motivation: ReadinessCheck['motivation'] = motivationCandidates.length > 0 ? motivationCandidates.reduce((worst, m) => (MOTIVATION_RANK[m] < MOTIVATION_RANK[worst] ? m : worst)) : (base?.motivation ?? 'normal');

  const check: ReadinessCheck = { date: dateIso, sleep, soreness, stress, motivation };
  if (a.overall) check.overall = a.overall;
  if (a.hours !== undefined) check.sleepHours = a.hours;
  if (a.quality !== undefined) check.sleepQuality = a.quality;
  if (a.stress !== undefined) check.stressLevel = a.stress;
  if (a.motivation !== undefined) check.motivationLevel = a.motivation;
  if (a.energy !== undefined) check.energyLevel = a.energy;
  if (a.habits !== undefined) check.habits = a.habits;
  if (zones.length > 0) check.soreZones = Object.fromEntries(zones) as ReadinessCheck['soreZones'];
  if (a.restingHr !== undefined) check.restingHr = a.restingHr;
  if (a.hrv !== undefined) check.hrv = a.hrv;
  if (a.hrvSource && (a.hrv !== undefined || a.restingHr !== undefined)) check.hrvSource = a.hrvSource;
  return check;
}

/** Las respuestas de la tarjeta que se guardaron en un check-in, para volver a abrirla y corregirla. */
export function answersFromCheck(check: ReadinessCheck | undefined): CardAnswers {
  if (!check) return { overall: null };
  return {
    overall: check.overall ?? null,
    hours: check.sleepHours,
    quality: check.sleepQuality,
    stress: check.stressLevel,
    motivation: check.motivationLevel,
    energy: check.energyLevel,
    habits: check.habits,
    soreZones: check.soreZones,
    restingHr: check.restingHr,
    hrv: check.hrv,
    ...(check.hrvSource ? { hrvSource: check.hrvSource } : {}),
  };
}

export { restingHrBaseline } from './hrv';

export type MorningTone = 'good' | 'mid' | 'warn' | 'bad' | 'sleep' | 'info' | 'neutral';
export type MorningIcon = 'trend-up' | 'trend-down' | 'equal' | 'moon' | 'shield' | 'shield-check' | 'flame' | 'brain' | 'heart' | 'bell' | 'check';
export interface MorningLine {
  icon: MorningIcon;
  tone: MorningTone;
  text: string;
}

export interface MorningDescribeInput {
  check: ReadinessCheck;
  /** `training` = hay sesión por entrenar, `rest` = día de descanso, `trained` = hoy ya entrenaste. */
  day: 'training' | 'rest' | 'trained';
  /** Si la sesión de hoy lleva bloque de accesorio (las agujetas solo lo recortan ahí). */
  hasAccessory: boolean;
  /** Factor de carga que sale del check-in (ver `getReadinessFactor`). */
  factor: number;
  /** Avisos de molestia que había vigentes al abrir la tarjeta y lo que contestaste de cada uno (sin contestar = sigue). */
  flags: { flag: PainFlag; answer: PainFollowUp | null }[];
  /** HRV y pulso de hoy frente a tu rango y tu media (ver `computeHrvPart`). */
  hrv: HrvPart;
  /** El semáforo de hoy (ver `engine/dayLight.ts`) y si en un día verde hay permiso para apretar (no en descarga ni cerca de competir). */
  light?: { color: DayLightColor; push: boolean; choice?: -1 | 1 } | null;
  /** El simulacro de la competición: hoy es el día, o fue ayer (y entonces se enseña cómo respondiste, si se midió). */
  simulacro?: { when: 'hoy' } | { when: 'ayer'; result: SimulacroResult } | null;
  /** Lo aprendido de ti que hoy ajusta el peso de cada factor en contra (ver `learnedScoreShift`). */
  learned?: LearnedShift | null;
  /** Agujetas fuertes en la zona del patrón de fuerza de hoy: la fuerza lleva una serie menos (ver `DailySession.soreStrengthCut`). */
  soreStrengthCut?: boolean;
  /** Las horas que has contado y lo que te devuelven (ver `engine/energy.ts`): se cuenta como uno de los cambios. */
  sleep?: { hours: number; gain: number; penalty?: number };
}

const fmtHours = (h: number) => {
  const m = Math.round((h % 1) * 60);
  return `${Math.floor(h)} h${m ? ` ${m}` : ''}`;
};

/**
 * Lo que de verdad cambia hoy por lo que has contado (`changes`) y lo que solo se apunta para aprender (`notes`). No promete
 * nada que el motor no haga: las agujetas recortan el accesorio, los avisos de molestia evitan sus movimientos, el check-in
 * mueve la carga con el factor de siempre; HRV y pulso restan a la preparación cuando caen fuera de tu rango; el sueño corto
 * solo se anota para aprender.
 */
export function describeMorning(input: MorningDescribeInput): { changes: MorningLine[]; notes: MorningLine[] } {
  const { check, day, hasAccessory, factor, flags, hrv, sleep, light, simulacro, learned, soreStrengthCut } = input;
  const changes: MorningLine[] = [];
  const notes: MorningLine[] = [];
  const seen = new Set<string>();
  const add = (list: MorningLine[], line: MorningLine) => {
    if (seen.has(line.text)) return;
    seen.add(line.text);
    list.push(line);
  };

  // El semáforo cambia la estructura de la sesión: lo primero que se dice.
  if (day === 'training' && light?.choice) {
    const what = light.color === 'rojo' ? 'recuperación activa — movilidad, técnica ligera y aeróbico suave' : light.color === 'ambar' ? 'una serie menos de fuerza y un WOD más corto' : 'la sesión completa, sin los recortes del semáforo';
    add(changes, light.choice === 1 ? { icon: 'trend-up', tone: 'mid', text: `Lo has elegido: ${what}` } : { icon: 'trend-down', tone: 'info', text: `Lo has elegido: ${what}` });
  } else if (day === 'training' && light) {
    if (light.color === 'rojo') add(changes, { icon: 'shield', tone: 'bad', text: 'Día rojo: cambio la sesión por recuperación activa — movilidad, técnica ligera y aeróbico suave' });
    else if (light.color === 'ambar') {
      add(changes, { icon: 'trend-down', tone: 'mid', text: `Día ámbar: una serie menos de fuerza y un WOD más corto${hasAccessory ? ', con una sola superserie de accesorio' : ''}` });
    } else add(changes, { icon: 'trend-up', tone: 'good', text: light.push ? 'Día verde: sesión completa y permiso para apretar algo más en el WOD' : 'Día verde: sesión completa, tal como está prevista' });
  }

  if (day === 'rest') add(changes, { icon: 'moon', tone: 'sleep', text: 'Hoy no hay sesión: lo que cuentas ajusta tu preparación de mañana' });
  else if (day === 'training' && light?.color !== 'rojo') {
    const pct = Math.round(Math.abs(factor - 1) * 100);
    if (factor > 1) add(changes, { icon: 'trend-up', tone: 'good', text: `Subo la intensidad un ${pct} %, el último tramo de la sesión` });
    else if (factor < 1) add(changes, { icon: 'trend-down', tone: 'bad', text: `Reduzco la carga de hoy un ${pct} %` });
    else add(changes, { icon: 'equal', tone: 'mid', text: 'Mantengo la carga prevista' });
  }

  // El simulacro de la competición: se mide antes y a la mañana siguiente, y de ahí sale cómo es el taper.
  if (simulacro?.when === 'hoy') {
    add(notes, {
      icon: 'heart',
      tone: 'info',
      text: check.hrv !== undefined || check.restingHr !== undefined
        ? 'Hoy es el simulacro: ya tienes la medición de antes; mañana mide otra vez tu HRV y tu pulso para ver cómo respondes'
        : 'Hoy es el simulacro: mide tu HRV y tu pulso antes de empezar y repite mañana para ver cómo respondes',
    });
  } else if (simulacro?.when === 'ayer') {
    const r = simulacro.result;
    if (!r.measured) {
      add(notes, { icon: 'heart', tone: 'info', text: 'Ayer fue el simulacro: sin tu HRV ni tu pulso de hoy no puedo ver cómo respondiste' });
    } else if (r.cost) {
      const parts: string[] = [];
      if (r.hrvDropPct !== null && r.hrvDropPct > 0) parts.push(`tu HRV está un ${r.hrvDropPct} % bajo tu media`);
      if (r.hrRise !== null && r.hrRise > 0) parts.push(`tu pulso ha subido ${r.hrRise} ppm`);
      add(changes, { icon: 'shield', tone: 'warn', text: `Ayer fue el simulacro y te costó (${parts.join(' y ')}): el taper será reforzado` });
    } else {
      const where = r.nextHrv !== null && r.priorAvg !== null ? ` (HRV ${r.nextHrv} ms, tu media ${r.priorAvg})` : '';
      add(notes, { icon: 'check', tone: 'good', text: `Ayer fue el simulacro y respondiste bien${where}: sigues con el taper previsto` });
    }
  }

  if (sleep && sleep.gain > 0) {
    add(changes, { icon: 'moon', tone: 'sleep', text: `Dormir ${fmtHours(sleep.hours)} te devuelve ${sleep.gain} ${sleep.gain === 1 ? 'punto' : 'puntos'} de energía` });
  }

  if (sleep?.penalty) add(changes, { icon: 'moon', tone: 'warn', text: `Noche corta: te resta ${sleep.penalty} ${sleep.penalty === 1 ? 'punto' : 'puntos'} de energía` });

  for (const { flag, answer } of flags) {
    const area = PAIN_AREA_LABEL[flag.area].toLowerCase();
    if (answer === 'paso') add(changes, { icon: 'shield-check', tone: 'good', text: `Quito el aviso de ${area}: la carga vuelve poco a poco` });
    else if (answer === 'mejor') add(changes, { icon: 'shield', tone: 'warn', text: `${PAIN_AREA_LABEL[flag.area]} mejor: lo mantengo unos días más y la carga vuelve poco a poco` });
    else add(changes, { icon: 'shield', tone: 'warn', text: `Sigo evitando ${PAIN_AREA_AVOID_TEXT[flag.area]} (${area})` });
  }

  for (const { text, level } of soreSummary(check.soreZones)) {
    if (day === 'training' && hasAccessory) {
      add(changes, level === 2 ? { icon: 'flame', tone: 'warn', text: `Cambio ${text} por otro trabajo en el accesorio` } : { icon: 'flame', tone: 'mid', text: `Una serie menos de ${text} en el accesorio` });
    } else {
      add(notes, { icon: 'flame', tone: 'mid', text: `Agujetas de ${text}: cuentan para tu preparación` });
    }
  }
  // Agujetas fuertes: el WOD evita esos movimientos y, si la zona es la del levantamiento de hoy, la fuerza lleva una serie menos.
  if (day === 'training' && soreSummary(check.soreZones).some((s) => s.level === 2)) {
    add(changes, {
      icon: 'flame',
      tone: 'warn',
      text: soreStrengthCut ? 'Con agujetas fuertes, el WOD evita esos movimientos y la fuerza lleva una serie menos' : 'Con agujetas fuertes, el WOD evita los movimientos que cargan esa zona',
    });
  }

  // Lo aprendido de ti: un factor que en tus datos te cuesta mucho cuenta doble, y uno que apenas te afecta no cuenta en contra.
  for (const l of learned?.lines ?? []) {
    if (l.kind === 'doble') add(changes, { icon: 'brain', tone: 'warn', text: l.text });
    else add(notes, { icon: 'check', tone: 'good', text: l.text });
  }

  if (check.stress === 'alto') add(changes, { icon: 'brain', tone: 'neutral', text: 'Estrés alto: resta a tu preparación de hoy' });
  if (check.motivation === 'baja') {
    const byEnergy = check.energyLevel !== undefined && check.energyLevel <= 1 && (check.motivationLevel === undefined || check.motivationLevel > 1);
    add(changes, { icon: 'brain', tone: 'neutral', text: byEnergy ? 'Energía baja: resta a tu preparación de hoy' : 'Motivación baja: resta a tu preparación de hoy' });
  }

  const shortSleep = (check.sleepHours !== undefined && check.sleepHours < 7) || (check.sleepQuality !== undefined && check.sleepQuality <= 2);
  if (shortSleep && !sleep?.penalty) {
    const what = check.sleepHours !== undefined && check.sleepHours < 7 ? `Sueño corto (${fmtHours(check.sleepHours)})` : 'Sueño de mala calidad';
    add(notes, { icon: 'moon', tone: 'sleep', text: `${what}: hoy recuperas menos` });
  }

  // HRV y pulso: con rango resta si cae por debajo (y una HRV baja pesa como señal en contra para la carga); sin rango solo se cuenta.
  const { status } = hrv;
  if (status.today) {
    const { rmssd } = status.today;
    if (status.state === 'listo' && status.range) {
      const where = `${rmssd} ms, ${VS_WORD[status.today.vs ?? 'normal']} (${status.range.low}–${status.range.high}${status.provisional ? ', provisional' : ''})`;
      if (hrv.hrvPenalty > 0) {
        const base = status.week?.vs === 'bajo' ? `Tu HRV de la semana (${status.week.avg} ms) está por debajo de tu rango` : `Tu HRV de hoy (${where})`;
        add(changes, { icon: 'heart', tone: 'warn', text: `${base}: resta ${hrv.hrvPenalty} ${hrv.hrvPenalty === 1 ? 'punto' : 'puntos'} a tu preparación` });
        if (day === 'training' && check.hrvVs === 'bajo') add(changes, { icon: 'trend-down', tone: 'warn', text: 'Una HRV baja cuenta como una señal en contra para la carga de hoy' });
      } else {
        add(notes, { icon: 'heart', tone: status.today.vs === 'bajo' ? 'warn' : 'good', text: `HRV ${where}${status.today.vs === 'bajo' ? '' : ': sin cambios'}` });
      }
    } else {
      add(notes, {
        icon: 'heart',
        tone: 'neutral',
        text:
          status.n < HRV_PROVISIONAL_MIN
            ? `HRV ${rmssd} ms apuntada: llevas ${status.n} de ${HRV_PROVISIONAL_MIN} mediciones para un primer rango`
            : `HRV ${rmssd} ms apuntada: mañana ya tendrás un rango provisional`,
      });
    }
  }
  if (status.hr.today !== null) {
    const { today: hr, baseline, delta } = status.hr;
    if (hrv.hrPenalty > 0) add(changes, { icon: 'heart', tone: 'warn', text: `Pulso ${hr} ppm, ${delta} por encima de tu media (${baseline}): resta ${hrv.hrPenalty} ${hrv.hrPenalty === 1 ? 'punto' : 'puntos'} a tu preparación` });
    else add(notes, { icon: 'heart', tone: 'neutral', text: baseline !== null ? `Pulso ${hr} ppm, como tu media (${baseline})` : `Pulso ${hr} ppm: lo apunto para calcular tu media` });
  }

  if ((check.habits?.length ?? 0) > 0) {
    const names = check.habits!.map((h) => HABIT_LABEL[h].toLowerCase());
    add(notes, { icon: 'check', tone: 'neutral', text: `Apunto ${names.join(', ')} para aprender cuánto te afecta` });
  }

  const pending = flags.filter(({ answer }) => answer !== 'paso');
  if (pending.length > 0) add(notes, { icon: 'bell', tone: 'info', text: `Mañana te preguntaré otra vez por ${pending.map(({ flag }) => PAIN_AREA_LABEL[flag.area].toLowerCase()).join(' y ')}` });

  if (changes.length === 0 && notes.length === 0) add(notes, { icon: 'check', tone: 'good', text: 'Nada más cambia hoy' });
  return { changes, notes };
}
