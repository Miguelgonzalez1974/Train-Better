import type { BenchmarkWorkout, Movement, MovementPattern } from '../data/movements/types';
import {
  getMovementById,
  getMovementsByBlock,
  benchmarkWorkouts,
  strengthMovements,
  olyMovements,
  skillMovements,
} from '../data/movements';
import { isTeamWod, usesExcludedMovement } from '../data/movements/excluded';
import { getSkillProgressionFor, skillProgressionStepAt, type SkillProgression } from '../data/movements/skillProgressions';
import { buildSkillFocusEntries, SKILL_FOCUS_TARGETS, skillEntriesOf, treeAdjustment, type SkillFocusSettings, type SkillResult } from './skillFocus';
import { benchmarkHasExplicitScheme } from '../data/movements/benchmarkCompleteness';
import type {
  AthleteProfile,
  BodyweightEntry,
  DailySession,
  Goal,
  IntensityRamp,
  Macrocycle,
  PainFlag,
  PersonalRecords,
  ReadinessCheck,
  RxOrScaled,
  SessionBlockResult,
  SessionHistoryEntry,
  StrengthProgram,
  VariantPersonalRecords,
  WodResult,
} from '../data/athlete/types';
import { SESSION_GEN_VERSION } from '../data/athlete/types';
import type { LevelTestPostpone } from '../data/athlete/types';
import { POSTPONE_TEXT, TEST_WOD_ID, testBriefing, testCandidate, testName, testNote, testSkippedByAthlete } from './levelTestPlan';
import {
  expectedStrengthSessionsPerWeek,
  getActiveMacrocycle,
  getDayPlan,
  getWeekdayIndex,
  isEmphasisDay,
  isStrengthOnlyDay,
  usesWeeklySplit,
  resolveDayEmphasis,
  resolveMacrocyclePhase,
  resolveWeekProgression,
  toLocalIsoDate,
  weeksSinceStart,
  type DayPlan,
  type PhaseProgress,
  doubleWodSlot,
  doubleWodSlotDate,
  isDoubleWodEnabled,
  type OlyFamily,
} from './periodization';
import { OLY_WEEK_SCHEMES, roundToNearestPlate, STRENGTH_WEEK_SCHEMES } from './oneRepMaxTables';
import { buildOlyWavePlan, pickOlyWaveTemplate } from './olyWaves';
import { buildComplexBlock, buildComplexPool, COMPLEX_WEEK_SETS, complexNote, pickComplex, type ComplexPool } from './olyComplexes';
import { HARDNESS_LOAD, HARDNESS_OLY_SETS, HARDNESS_SETS, HARDNESS_WOD_VOLUME, hardnessMode, type HardnessLevel } from './hardness';
import { getRecentMovementIds, pickLeastRecentlyUsed, pickManyVaried, pickVaried, pickVariedWithPreference } from './variability';
import { getGoalProgress, isGoalBehindSchedule } from './goalProgress';
import { pickPriorityGoal } from './goalPriority';
import {
  dominantWodDomain,
  ASCENDING_LADDER_FILLER_STEPS,
  ASCENDING_LADDER_SCHEMES,
  DESCENDING_LADDER_FILLER_STEPS,
  DESCENDING_LADDER_SCHEMES,
  generateWodName,
  getWodDomain,
  pickSmartBenchmark,
  resolveEnergySystem,
  resolveEnergySystemPlan,
  RISING_LOAD_INTERVAL_INCREMENT_PERCENT,
  RISING_LOAD_INTERVAL_STEPS,
  CARDIO_CHIPPER_BASE,
  CARDIO_CHIPPER_TIERS,
  CARDIO_MACHINE_IDS,
  KETTLEBELL_SIZES_KG,
  WOD_BARBELL_LOAD_PERCENT,
  WOD_EFFORT_BY_WEEK,
  WOD_PAIR_AFFINITY,
  WOD_PRESCRIPTION,
  WOD_RX_BW_FRACTION,
  WOD_TIME_DOMAIN,
  type EnergySystem,
  type WodDomain,
  type WodFormatKind,
  type WodTimeDomain,
} from './wodDomains';
import { calibrateWodTarget, estimateWodTarget, getWodPerformance, parsePublishedGoal, type WodTarget } from './wodTargets';
import { getLibraryWod, libraryWods, type LibraryWod } from '../data/library/libraryWods';
import { getCatalogWod, getWodCatalog, type CatalogWod, type WodSource } from './wodCatalog';
import { competitionInfo, isCompetitionTaper, type CompetitionDay } from './competition';
import { resolveCompetitionDay } from './taperPlan';
import { sustainedLowReadiness } from './readinessTrend';
import { PREHAB_GROUP_LABEL, prehabNeeds, prehabNote, prehabTag, type PrehabNeed } from './prehab';
import { localizeWodText } from './wodUnits';
import { explainChoice, rankCatalogWods, rankedSequence, SOURCE_LABEL, type RankedWod, type SelectionContext, conflictsWithPain } from './wodSelection';
import { categoryOfCatalogWod, WOD_CATEGORY_LABEL } from './wodCategory';
import { wodCategoryNeed, type WodNeed } from './levelCategories';
import { DEFAULT_WOD_EFFORT_MODE, KEEP_IF_FIT_ATLEAST, MIN_FIT_GAIN, effortFitScore, rerankByEffort } from './wodEffort';
import { getWodProfile } from './wodProfile';
import { estimatePlannedStrain } from './plannedStrain';
import { buildStrainTarget } from './strainTarget';
import { learnStrain } from './strainLearning';
import { historyStamp, lastHistoryDate, painStamp } from '../data/athlete/historyStamp';
import { suggestAccessoryLoadKg, type AccessoryLoadContext } from './accessoryLoads';
import {
  computeAcwr,
  computePatternFatigue,
  getPatternFatigueFactor,
  isPatternOvercooked,
  overcookedPatterns,
  type AcwrZone,
  type PatternFatigue,
} from './loadMetrics';
import { combineAutoregFactors, getAutoregFactor, getAutoregNote, getRpeAutoregFactor, getWodLoadFactor } from './autoregulation';
import { getReadinessCheckForDate, getReadinessFactor, READINESS_TEST_POSTPONE_NOTE } from './readiness';
import { soreRoleLevels, soreStrongPatterns } from './morningCheckIn';
import { legsFatigueFromYesterday, withLegsFatigue } from './legsFatigue';
import { recoveryTrend, recoveryTrendReason } from './recoveryTrend';
import { AMBER_MAX_SUPERSETS, AMBER_STRENGTH_SETS, AMBER_WOD_VOLUME, GREEN_WOD_VOLUME, lightReason, resolveDayLight } from './dayLight';
import { resolveTrainingWeek, DELOAD_REASON_NOTE } from './deload';
import { resolveOlyPRKey, resolveStrengthPRKey, resolveVariantPR, resolveVariantPRKey } from './prResolution';
import { PER_DUMBBELL_ACCESSORY_IDS } from '../data/movements/loadUnits';
import {
  avoidOlyFamilyRepeat,
  avoidPatternRepeat,
  WEAK_POINT_BIAS_CHANCE,
  weakestUntrainedOlyFamily,
  weakestUntrainedStrengthPattern,
  weeklyUnderTrainedPattern,
} from './movementBalance';
import { computeWeakPoints } from './weakPoints';
import { getImbalanceBias, type ImbalanceBias } from './imbalances';
import { buildMicrocyclePlan, type DayIntensity } from './weekPlan';
import { ACCESSORY_ROLE_FOR_PATTERN, emphasisLevers, sessionEmphasis } from './programmingEmphasis';
import { rng, seededRng, withSeededRng } from './rng';
import { COMBINED_TAIL_PREFIX } from './levelNextStep';
import { liftProgressionFactor, OLY_PRIMER_REPS, progressionNote, SEASON_TOP_PCT, seasonLiftFactor } from './progression';
import { seasonWodFor } from './seasonPicks';
import { GYM_FORMAT, gymPiece, seasonGymDose, seasonGymFor } from './seasonGymDose';
import {
  computeResponseProfile,
  engineResponseProfile,
  liftTierFor,
  bodyweightLoadFactor,
  perLiftLoadFactor,
  setFeelLoadFactor,
  stalledOlyFamily,
  stalledStrengthPattern,
  type ResponseProfile,
} from './responseProfile';
import { getActiveStrengthProgram, resolveStrengthProgramDay } from './strengthPrograms';
import { withExtraLoad } from './companionLoad';
import { companionPhaseAdjust } from './companionPhase';
import { companionPosition, companionTotalSessions, companionWeeks, isCompanionTestSession, supportsCompanion } from './strengthCompanion';
import { texasSessionAt } from './texasClassic';
import { HALTERO_TOTAL_WEEKS, resolveHalteroDay } from './halteroProgram';
import {
  MAYHEM_BASE_TOTAL_WEEKS,
  MAYHEM_PICO_TOTAL_WEEKS,
  MAYHEM_TECNICA_TOTAL_WEEKS,
  resolveMayhemBaseDay,
  resolveMayhemPicoDay,
  resolveMayhemTecnicaDay,
} from './mayhemProgram';
import {
  avoidsMovement,
  benchmarkConflictsWithPain,
  filterAvoidingPain,
  getActivePainFlags,
  getAvoidedPatterns,
  getPainReintroFactor,
  getPainReintroPatterns,
  PAIN_AREA_LABEL,
} from './painFlags';
import { getRampFactor, isWodRampActive } from './intensityRamp';
import { TEMPORADA_BLOCK_LABEL, TEMPORADA_ID, temporadaDay } from './temporada2027';
import { GYM_DOSES, seasonEasyAt } from '../data/library/temporada2027Wods';
import { serveSeasonWod } from './temporada2027Wod';
import {
  temporadaAccessoryBlocks,
  temporadaComplex,
  temporadaComplexBlocks,
  temporadaGymTestBlocks,
  temporadaOlyBlock,
  temporadaOlyPrep,
  temporadaReason,
  temporadaStrengthBlock,
} from './temporada2027Blocks';
import { WOD_WARMUP_SUBGROUP } from './warmupSubgroups';

export { OLY_ROOT_PR_MAP, resolveOlyPRKey, resolveStrengthPRKey, resolveVariantPRKey, STRENGTH_ROOT_PR_MAP } from './prResolution';

/**
 * Los mismos fragmentos que ya se concatenan en `notes` de un bloque (aviso de dolor, sesgo de
 * punto debil/balance semanal, rampa de vuelta, autorregulacion) tambien se recogen aparte, limpios
 * de espacios, para el resumen "por que tu sesion es asi hoy" (`DailySession.coachReasons`) — misma
 * fuente de verdad que el texto ya visible en el bloque, nunca una segunda logica que pueda
 * desincronizarse de el.
 */
function collectReasons(...fragments: (string | undefined)[]): string[] {
  return fragments.map((f) => f?.trim()).filter((f): f is string => Boolean(f));
}

/**
 * Con que probabilidad el motor prioriza el levantamiento/familia infra-desarrollado de un par en
 * desbalance (ver `getImbalanceBias`). Mas bajo que un objetivo activo — es un ajuste fino, no una
 * orden — y solo entra cuando nada mas alto (objetivo, hueco semanal, punto debil de patron) actua.
 */
const IMBALANCE_BIAS_CHANCE = 0.45;

/**
 * Empuje EXTRA que un objetivo de oly urgente le da a su familia por encima del plan de semana —
 * el planificador de microciclo (`weekPlan.buildMicrocyclePlan`) ya reserva la familia del objetivo
 * como ancla (mayoria de los dias de oly de la semana, alternando igualmente), asi que esto es solo
 * un empujon fino sobre esa base, no una segunda fuente de sesgo a maxima potencia — con
 * `pref.preferChance` (0.6-0.95, pensado para "que movimiento DENTRO de la familia", no "que
 * familia") la semana entera acababa siendo casi una sola familia.
 */
const OLY_GOAL_URGENT_BIAS_CHANCE = 0.25;

/** Perfil de respuesta: frecuencia extra que gana el lift de un objetivo que progresa despacio/retrocede. */
const STALLED_LIFT_FREQ_BONUS = 0.15;
/** Perfil de respuesta: el sesgo de reporte de RPE (±2 pts) se traduce en un factor de carga acotado a ±3%. */
function clampResponseBias(rpeBias: number): number {
  return Math.min(1.03, Math.max(0.97, 1 + rpeBias * 0.015));
}

/**
 * Rol funcional de un movimiento dentro del bloque de accesorio. El dia de accesorio se construye
 * como 1-2 superseries "principal + contraste" (patron del dia 4 de Mayhem Burgener): pierna
 * unilateral + salto, empuje + tiron, etc. Los ids salen del catalogo (accessory / wod / strength) —
 * no hace falta que sean de bloque 'accessory', igual que en STRENGTH_SUPERSET_POOL.
 */
type AccessoryRole = 'unilateralLeg' | 'plyo' | 'posterior' | 'hPush' | 'vPush' | 'hPull' | 'vPull';

const ACCESSORY_ROLE_POOL: Record<AccessoryRole, string[]> = {
  unilateralLeg: ['walking-lunge', 'reverse-lunge', 'bulgarian-split-squat', 'step-up', 'cossack-squat'],
  plyo: ['box-jump', 'broad-jump', 'jumping-lunge'],
  posterior: ['romanian-deadlift', 'good-morning', 'back-extension', 'ghd-hip-extension', 'hip-thrust'],
  hPush: ['close-grip-bench-press', 'dumbbell-bench-press', 'push-up', 'dumbbell-floor-press', 'bench-press'],
  vPush: ['seated-strict-press', 'dumbbell-z-press', 'lateral-raise', 'strict-press'],
  hPull: ['pendlay-row', 'landmine-row', 'chest-supported-row', 'single-arm-dumbbell-row'],
  vPull: ['strict-pull-up', 'kipping-pull-up', 'chest-to-bar-pull-up', 'lat-pulldown'],
};

/** Variantes que para el atleta son el mismo ejercicio: si una ya está en la fuerza de hoy, ni el accesorio ni el core repiten ninguna. */
const SAME_EXERCISE: string[][] = [
  ['back-extension', 'ghd-hip-extension'],
  ['good-morning', 'romanian-deadlift'],
  ['strict-press', 'seated-strict-press', 'dumbbell-z-press'],
  ['bench-press', 'close-grip-bench-press', 'dumbbell-bench-press', 'dumbbell-floor-press'],
  ['strict-pull-up', 'kipping-pull-up', 'chest-to-bar-pull-up'],
];

/** Lo que hoy ya se hace en la fuerza, con sus variantes. */
export function withSameExercise(ids: string[]): Set<string> {
  return new Set([...ids, ...SAME_EXERCISE.filter((group) => group.some((id) => ids.includes(id))).flat()]);
}

/** Familia del levantamiento principal de hoy -> las superseries de accesorio que mejor complementan. */
type StrengthFamily = 'lower' | 'push' | 'pull';

function strengthFamilyOf(pattern: MovementPattern): StrengthFamily {
  if (pattern === 'horizontalPush' || pattern === 'verticalPush') return 'push';
  if (pattern === 'horizontalPull' || pattern === 'verticalPull') return 'pull';
  return 'lower';
}

/**
 * Familia de fuerza que MENOS días tuvo en la semana (según el reparto del microciclo) — es la que
 * el bloque de accesorios complementa, para equilibrar el volumen semanal en vez de mirar solo el
 * día de hoy. `pull` casi nunca sale como patrón de fuerza principal (el ciclo es squat/hinge/
 * verticalPush/horizontalPush), así que se le da ventaja de desempate.
 */
function leastTrainedFamily(weekPatterns: readonly MovementPattern[]): StrengthFamily {
  const count: Record<StrengthFamily, number> = { lower: 0, push: 0, pull: 0 };
  for (const p of weekPatterns) count[strengthFamilyOf(p)] += 1;
  const order: StrengthFamily[] = ['pull', 'push', 'lower'];
  return order.reduce((best, fam) => (count[fam] < count[best] ? fam : best), order[0]);
}

interface AccessorySupersetPlan {
  roles: [AccessoryRole, AccessoryRole];
  label: string;
  rationale: string;
}

const ACCESSORY_SUPERSET_PLAN: Record<StrengthFamily, AccessorySupersetPlan[]> = {
  lower: [
    { roles: ['unilateralLeg', 'plyo'], label: 'Pierna unilateral + salto', rationale: 'Corrige asimetrías de pierna y añade potencia sin recargar la sentadilla de hoy.' },
    { roles: ['hPull', 'vPull'], label: 'Tirón horizontal + vertical', rationale: 'Volumen de espalda para equilibrar la sesión de tren inferior.' },
  ],
  push: [
    { roles: ['hPull', 'vPull'], label: 'Tirón horizontal + vertical', rationale: 'Equilibrio empuje/tirón para proteger el hombro tras el press de hoy.' },
    { roles: ['unilateralLeg', 'posterior'], label: 'Pierna unilateral + cadena posterior', rationale: 'Mantenimiento de tren inferior a baja fatiga en un día de empuje.' },
  ],
  pull: [
    { roles: ['hPush', 'vPush'], label: 'Empuje horizontal + vertical', rationale: 'Equilibrio tirón/empuje tras el trabajo de espalda de hoy.' },
    { roles: ['unilateralLeg', 'plyo'], label: 'Pierna unilateral + salto', rationale: 'Potencia y simetría de pierna sin recargar el patrón de hoy.' },
  ],
};

/** Reps del accesorio por semana de meso — sube intensidad y baja reps hacia el pico, descarga en W4. */
const ACCESSORY_WEEK_SCHEME: Record<1 | 2 | 3 | 4, { reps: string; note: string }> = {
  1: { reps: '10-12', note: 'Sube la carga cada serie hasta un tope exigente; deja 2 repeticiones en reserva.' },
  2: { reps: '8-10', note: 'Sube la carga cada serie; la última debe costar de verdad (1-2 en reserva).' },
  3: { reps: '6-8', note: 'Series cortas y pesadas — para a 1 repetición del fallo.' },
  4: { reps: '12-15', note: 'Semana de descarga: carga moderada, técnica limpia, sin acercarte al fallo.' },
};

/** Con agujetas fuertes, a qué rol se pasa primero: tirones y empujes antes que cadena posterior y piernas. */
const ACCESSORY_SORE_FALLBACK_ORDER: AccessoryRole[] = ['hPull', 'vPull', 'hPush', 'vPush', 'posterior', 'unilateralLeg', 'plyo'];

const ACCESSORY_ROLE_LABEL: Record<AccessoryRole, string> = {
  unilateralLeg: 'Pierna unilateral',
  plyo: 'Salto',
  posterior: 'Cadena posterior',
  hPush: 'Empuje horizontal',
  vPush: 'Empuje vertical',
  hPull: 'Tirón horizontal',
  vPull: 'Tirón vertical',
};

/** Patron de fuerza marcado "a trabajar" por computeWeakPoints -> rol de accesorio que lo refuerza. */
const WEAK_POINT_ACCESSORY_ROLE: Record<string, AccessoryRole> = {
  squat: 'unilateralLeg',
  hinge: 'posterior',
  horizontalPush: 'hPush',
  verticalPush: 'vPush',
};

/** Categorías del circuito de core — se rota entre ellas para que no sea siempre lo mismo. */
type CoreCategory = 'antiExtension' | 'antiRotation' | 'flexion' | 'carry' | 'extension';

const CORE_POOL: Record<CoreCategory, string[]> = {
  // Extension de tronco/cadera (cadena posterior del tronco): en 500 bloques de core de PushJerk desde
  // 2022, el GHD hip extension es el movimiento mas usado. Sin carga externa, para el circuito de reps.
  extension: ['ghd-hip-extension', 'back-extension'],
  antiExtension: ['weighted-plank', 'dead-bug', 'ab-wheel-rollout', 'plank', 'hollow-hold', 'hollow-rock', 'handstand-hold', 'superman-hold'],
  antiRotation: ['pallof-press', 'side-plank-hold', 'russian-twist'],
  flexion: ['toes-to-bar', 'ghd-situp', 'v-up', 'abmat-situp', 'hanging-leg-raise', 'lying-leg-raise', 'flutter-kick', 'mountain-climbers', 'ball-slam', 'l-sit'],
  carry: ['farmers-carry', 'suitcase-carry'],
};

const CORE_REPS: Record<CoreCategory, string> = {
  antiExtension: '30-45 s',
  antiRotation: '10-12/lado',
  flexion: '12-15',
  carry: '30-40 m',
  extension: '12-15',
};

/**
 * Subconjunto de core apto para el formato en INTERVALO (Tabata 20/10) — isométricos y dinámicos de
 * tronco tomados del banco de core de `docs/importar-coach-ia.md`. Los carries y los movimientos con
 * carga externa quedan fuera: 20 s de acarreo o de slam no encajan en ese formato.
 */
const CORE_INTERVAL_IDS = [
  'hollow-rock',
  'hollow-hold',
  'superman-hold',
  'plank',
  'weighted-plank',
  'side-plank-hold',
  'russian-twist',
  'flutter-kick',
  'mountain-climbers',
  'handstand-hold',
  'ghd-situp',
  'abmat-situp',
  'v-up',
];

/** Orden de categorías de core segun el patron de fuerza del dia (lo primero pesa mas en la seleccion). */
const CORE_PRIORITY_BY_FAMILY: Record<StrengthFamily, CoreCategory[]> = {
  lower: ['antiExtension', 'carry', 'antiRotation', 'flexion', 'extension'],
  push: ['antiRotation', 'flexion', 'extension', 'antiExtension', 'carry'],
  pull: ['flexion', 'extension', 'antiRotation', 'carry', 'antiExtension'],
};

/**
 * Segundo movimiento (A2) que se empareja en superserie con el levantamiento principal de fuerza,
 * por patron. Empuje -> su antagonista de tiron (equilibrio de hombro, estilo "bench + row" /
 * "press + laterales"); tren inferior -> cadena posterior o unilateral. Ids del catalogo de
 * accesorios.
 */
const STRENGTH_SUPERSET_POOL: Partial<Record<MovementPattern, string[]>> = {
  horizontalPush: ['single-arm-dumbbell-row', 'pendlay-row', 'landmine-row', 'chest-supported-row'],
  verticalPush: ['strict-pull-up', 'lateral-raise', 'face-pull', 'lat-pulldown', 'band-pull-apart'],
  squat: ['good-morning', 'back-extension', 'hip-thrust', 'bulgarian-split-squat'],
  hinge: ['hip-thrust', 'ghd-hip-extension', 'back-extension', 'ab-wheel-rollout', 'weighted-plank', 'pallof-press'],
};

/** `trainingDayIndex` del viernes en el calendario de 6 dias (el dia del peso muerto en el split, o del doble WOD cuando el coach lo mete). */
const DOUBLE_WOD_FRIDAY_IDX = 4;

/** El complemento del split semanal progresa como el accesorio: series de la dosis del día, reps y carga de la semana del meso. */
interface ComplementProgression {
  dose: DayDose;
  loadCtx: Pick<AccessoryLoadContext, 'prs' | 'bodyweightKg' | 'loadFactor'>;
}

/**
 * Cuanto de a menudo el bloque de fuerza lleva un A2 en superserie. El press y el bench se
 * emparejan SIEMPRE con su tiron antagonista (salud de hombro); squat y peso muerto, con menos
 * frecuencia. En pico y descarga (semanas 3-4) vuelve a un solo movimiento: se recorta volumen.
 */
function strengthSupersetChance(pattern: MovementPattern, week: 1 | 2 | 3 | 4): number {
  if (week >= 3) return 0;
  return pattern === 'horizontalPush' || pattern === 'verticalPush' ? 1 : 0.6;
}

/** El A2 del bloque de fuerza (superserie con el levantamiento principal), o null si hoy no toca. */
function buildStrengthSuperset(
  pattern: MovementPattern,
  week: 1 | 2 | 3 | 4,
  mainMovementId: string,
  recentIds: Set<string>,
  avoidedPatterns: Set<MovementPattern>,
  /** Split semanal: el complemento sale SIEMPRE (cada dia es fuerza + un complemento) y progresa con la semana del meso. */
  progression?: ComplementProgression,
): SessionBlockResult | null {
  if (!progression && rng() >= strengthSupersetChance(pattern, week)) return null;
  const ids = STRENGTH_SUPERSET_POOL[pattern];
  if (!ids) return null;
  const pool = filterAvoidingPain(
    ids.map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)),
    avoidedPatterns,
  );
  const pick = pickVaried(pool, new Set([...recentIds, mainMovementId]));
  if (!pick) return null;
  if (progression) {
    const scheme = ACCESSORY_WEEK_SCHEME[week];
    const loadKg = suggestAccessoryLoadKg(pick.id, { ...progression.loadCtx, week, doseLoad: progression.dose.strengthLoad });
    return {
      block: 'strength',
      movementId: pick.id,
      sets: Math.min(4, Math.max(2, Math.round(3 * progression.dose.strengthSets))),
      reps: scheme.reps,
      loadKg,
      notes: `Complemento del día (A2), en superserie con el levantamiento principal. ${scheme.note}${loadKg !== undefined ? ' Carga sugerida orientativa desde tus PRs: ajústala a la reserva indicada.' : ''}`,
    };
  }
  return {
    block: 'strength',
    movementId: pick.id,
    sets: 3,
    reps: '10-12',
    notes:
      'Superserie con el levantamiento principal (A2): carga moderada, deja 2-3 repeticiones en reserva — equilibra el patrón y suma volumen sin restarle a la barra pesada.',
  };
}

const WOD_FORMAT_RATIONALE: Record<WodFormatKind, string> = {
  forTime: 'Estímulo de intensidad — controla el ritmo en las primeras rondas para no colapsar al final.',
  amrap: 'Acumula el máximo de rondas de calidad — no sacrifiques técnica por velocidad.',
  emom: 'Gestiona el descanso dentro del minuto — la técnica manda sobre la velocidad.',
  interval: 'Cada intervalo debe sobrarte descanso — si llegas justo, baja el ritmo en el siguiente.',
  ladder: 'Empieza ligero y controlado: la exigencia real llega en las últimas rondas, no en la primera.',
  chipper: 'Una sola ronda larga — reparte el esfuerzo, no ataques los primeros movimientos como un sprint.',
  descendingLadder: 'Reps que bajan cada ronda — sal fuerte, el volumen real está en la primera ronda, no en la última.',
  ascendingLadder: 'Reps que suben cada ronda — dosifica desde el principio, el peligro real está en los últimos peldaños, no en los primeros.',
  risingInterval: 'Sube la exigencia cada ronda hasta que de verdad no puedas completarla en el tiempo — para ahí, no antes.',
  risingLoadInterval: 'Cada ronda: primero el movimiento de barra (sube ~5% de peso), luego el segundo a peso corporal y reps fijas — mantén la técnica intacta y para en la primera ronda que de verdad no completes.',
  descendingLadderFiller: 'El peaje de cardio entre cada tramo es fijo — el ritmo real se ajusta en el movimiento principal, no en el peaje.',
  ascendingLadderFiller: 'Sigue subiendo la escalera mientras quede reloj — anota en qué escalón te pilla el final.',
  barbellComplex: 'Tres movimientos de barra con un peaje de cardio fijo entre cada uno — reparte el esfuerzo entre los tres, no vacíes el depósito en el primero.',
  maxReps: 'Puntúa por repeticiones totales — en cada ventana muévete a un ritmo que puedas repetir en la siguiente, no salgas a sprint y te apagues.',
  cardioChipper: 'Puro motor: 3 bloques que van a menos. Sal conservador en el primer bloque — es el más largo — y aprieta cuando veas el final.',
  sandwich: 'Entrada y salida son el mismo cardio, con las rondas en medio — no esprintes la entrada: la salida te pilla con piernas y agarre cargados.',
  library: 'WOD real de la programación de PushJerk: respeta la estructura original y ajusta el ritmo al RPE de hoy, no al de la pizarra.',
};

/** Prefijo de formato de un WOD de la biblioteca — el mismo que usa `inferScoreTypeFromFormat` para pedir el resultado correcto. */
function libraryFormatLabel(w: LibraryWod): string {
  const prefix = w.scoreType === 'time' ? 'For Time' : w.scoreType === 'rounds+reps' ? 'AMRAP' : /EMOM|E\d+MOM|every/i.test(w.header) ? 'EMOM' : 'Al máximo';
  return `${prefix} — WOD real: ${w.header}`;
}

/**
 * Entradas de bloque de un WOD de la biblioteca: los movimientos y cantidades del original con las cargas
 * del coach (PR / peso corporal / autorregulacion) en vez de las Rx en lb. El objetivo publicado, si se lee
 * sin ambiguedad, va estructurado (para juzgar el resultado); si no, la frase original va tal cual en la nota.
 */
function serveLibraryWod(
  w: LibraryWod,
  baseNotes: string,
  prs: PersonalRecords,
  bodyweightKg: number | null,
  loadFactor: number,
  title = `PushJerk ${w.date}`,
): SessionBlockResult[] {
  const format = libraryFormatLabel(w);
  const published = parsePublishedGoal(w.goal, w.scoreType);
  const goalNote = published ? ` ${published.note}` : w.goal ? ` Objetivo publicado por la fuente: ${w.goal}` : '';
  const notes =
    `${baseNotes} WOD real de PushJerk (${w.date}). Las cargas de cada movimiento son las que calcula el coach para ti; las del texto original son Rx de PushJerk en lb.` +
    `${goalNote} Estructura original:\n${w.original}`;
  return w.lines.map(([id, reps]) => ({
    block: 'wod' as const,
    movementId: id,
    reps,
    loadKg: wodMovementLoadKg(getMovementById(id)!, prs, bodyweightKg, loadFactor),
    format,
    title,
    notes,
    wodTarget: wodTargetField(published),
    wodLibraryId: w.id,
  }));
}

/** Minutos que dura un WOD de la biblioteca segun su cabecera ("12 min AMRAP") o su objetivo publicado ("10-12 min"); null si no se sabe. */
function libraryMinutes(w: LibraryWod): number | null {
  const amrap = w.header.match(/^(\d+)\s*min/i);
  if (amrap) return Number(amrap[1]);
  const goal = parsePublishedGoal(w.goal, w.scoreType);
  return goal && goal.unit === 'seconds' ? goal.high / 60 : null;
}

/**
 * Parte 2 de un dia de doble WOD: un WOD real que complementa a la parte 1 — otro dominio (barra,
 * gimnasticos o cardio), ningun movimiento ni patron compartido, formato de puntuacion distinto y de
 * duracion parecida a la de la parte 1 (~12 min como en PushJerk). Si el filtro estricto deja el pool
 * vacio se relaja por pasos (primero el dominio, luego el patron, luego la duracion); solo el movimiento
 * repetido es innegociable. `null` si la biblioteca no tiene nada compatible.
 */
function pickLibraryPartB(
  partA: SessionBlockResult[],
  history: SessionHistoryEntry[],
  excludePatterns: Set<MovementPattern>,
  painAvoided: Set<MovementPattern> = new Set(),
): LibraryWod | null {
  const aIds = new Set(partA.map((b) => b.movementId));
  const aPatterns = new Set([...aIds].map((id) => getMovementById(id)?.pattern).filter((p): p is MovementPattern => Boolean(p)));
  const aDomain = dominantWodDomain([...aIds]);
  const aFormat = partA[0]?.format ?? '';
  const aScore = aFormat.startsWith('AMRAP') ? 'rounds+reps' : aFormat.startsWith('For Time') || /^\d/.test(aFormat) ? 'time' : 'reps';
  const used = new Set(history.slice(-LIBRARY_RECENT_WINDOW).map((e) => e.wodLibraryId).filter((id): id is string => Boolean(id)));
  const base = libraryWods.filter((w) => {
    if (used.has(w.id) || w.lines.length > 5) return false;
    return w.lines.every(([id]) => {
      const m = getMovementById(id);
      return m !== undefined && !excludePatterns.has(m.pattern) && !avoidsMovement(painAvoided, m) && !aIds.has(id);
    });
  });
  const sharesPattern = (w: LibraryWod) => w.lines.some(([id]) => aPatterns.has(getMovementById(id)!.pattern));
  const sameDomain = (w: LibraryWod) => dominantWodDomain(w.lines.map(([id]) => id)) === aDomain;
  const okDuration = (w: LibraryWod) => {
    const min = libraryMinutes(w);
    return min === null || (min >= 8 && min <= 16);
  };
  const tiers: ((w: LibraryWod) => boolean)[] = [
    (w) => !sameDomain(w) && !sharesPattern(w) && okDuration(w),
    (w) => !sharesPattern(w) && okDuration(w),
    (w) => okDuration(w),
    () => true,
  ];
  for (const ok of tiers) {
    const pool = base.filter(ok);
    if (pool.length === 0) continue;
    // Prefiere otro tipo de puntuacion que la parte 1 (rondas por tiempo + AMRAP, escalera + AMRAP…).
    const weighted = pool.map((w) => ({ w, weight: w.scoreType !== aScore ? 3 : 1 }));
    let roll = rng() * weighted.reduce((s, c) => s + c.weight, 0);
    return (weighted.find((c) => (roll -= c.weight) < 0) ?? weighted[weighted.length - 1]).w;
  }
  return null;
}

/**
 * `true` solo mientras `planWeekLocks` simula un dia para decidir la ESTRUCTURA de la semana (que dia es doble).
 * Esas sesiones simuladas se encadenan con entradas de historial neutras (RPE 7, 60 min) que no son reales: el
 * estado que derivan (ACWR alto, descarga) es un artefacto, asi que no debe vetar el doble al planificar. El
 * veto de seguridad real se aplica cuando el dia se genera de verdad. Todo es sincrono, sin reentrada.
 */
let planningPass = false;

/** Peso del formato "WOD real" en el sorteo de formatos (cada uno de los demas pesa 1): es una familia con ~1.300 WODs distintos detras. */
const LIBRARY_FORMAT_WEIGHT = 5;
/** Cuántos WODs recientes de la biblioteca se descartan del sorteo (con ~1.000 disponibles, no se repite en años). */
const LIBRARY_RECENT_WINDOW = 120;
/** Máximo de líneas de movimiento de un WOD de la biblioteca para servirlo como WOD del día. */
const LIBRARY_MAX_LINES = 6;

/**
 * Grupos de movimientos de WOD que son casi el mismo ejercicio. En cuanto uno del grupo entra en el
 * WOD, el resto quedan bloqueados para esa selección — no tiene sentido un WOD con "box jump" y "box
 * jump over" a la vez, ni con dos variantes de dominada.
 */
export const WOD_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['box-jump', 'box-jump-over', 'burpee-box-jump-over'],
  ['kettlebell-swing-russian', 'kettlebell-swing-american'],
  ['strict-pull-up', 'kipping-pull-up', 'chest-to-bar-pull-up', 'butterfly-pull-up', 'banded-pull-up', 'jumping-pull-up'],
  ['handstand-push-up', 'kipping-hspu'],
  ['bar-muscle-up', 'ring-muscle-up'],
  ['wall-walk', 'wall-walk-alt'],
  ['rope-climb', 'legless-rope-climb'],
  ['double-under', 'single-under'],
  ['toes-to-bar', 'knees-to-elbow'],
  ['burpee', 'bar-facing-burpee', 'burpee-to-target', 'lateral-burpee'],
  ['thruster', 'dumbbell-thruster'],
  ['clean', 'power-clean', 'hang-clean', 'hang-power-clean', 'hang-squat-clean'],
  ['snatch', 'power-snatch', 'hang-snatch', 'hang-power-snatch', 'hang-squat-snatch'],
  ['clean-and-jerk', 'power-clean-and-jerk'],
  ['dumbbell-snatch', 'dumbbell-power-snatch', 'kettlebell-snatch'],
  ['push-up', 'hand-release-push-up'],
  ['deadlift', 'dumbbell-deadlift'],
];

/** Ids del mismo grupo de sinónimos que alguno de `pickedIds` (sin incluir los ya elegidos). */
function wodSynonymBlockedIds(pickedIds: readonly string[]): Set<string> {
  const picked = new Set(pickedIds);
  const blocked = new Set<string>();
  for (const group of WOD_SYNONYM_GROUPS) {
    if (group.some((id) => picked.has(id))) {
      for (const id of group) if (!picked.has(id)) blocked.add(id);
    }
  }
  return blocked;
}

/**
 * De un pool de candidatos, el que MEJOR encaja con lo ya elegido según `WOD_PAIR_AFFINITY` — o
 * `undefined` si ninguno figura como buena pareja. Suma el peso por ranking de cada pick que lo
 * prefiere, así una combinación que encaja con dos movimientos ya elegidos pesa más que otra que
 * solo encaja con uno.
 */
export function bestAffinityPartner(pickedIds: readonly string[], candidates: readonly Movement[]): string | undefined {
  const candIds = new Set(candidates.map((c) => c.id));
  const score = new Map<string, number>();
  for (const pid of pickedIds) {
    const partners = WOD_PAIR_AFFINITY[pid] ?? [];
    partners.forEach((partnerId, rank) => {
      if (!candIds.has(partnerId)) return;
      score.set(partnerId, (score.get(partnerId) ?? 0) + (partners.length - rank));
    });
  }
  if (score.size === 0) return undefined;
  return [...score.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/**
 * Pista de ritmo CUANTIFICADA segun el formato — un numero concreto que clavar, ademas del consejo
 * tactico general de `WOD_FORMAT_RATIONALE`. Vacia para los formatos donde no hay una cifra util que
 * dar (el objetivo de esos ya lo cubre el RPE de la semana + el consejo tactico).
 */
function wodQuantCue(kind: WodFormatKind, td: WodTimeDomain): string {
  switch (kind) {
    case 'amrap':
    case 'ascendingLadderFiller':
      return `Ritmo para sostener los ${td.amrapMin} min enteros — anota las rondas para comparar.`;
    case 'emom':
      return 'Que el trabajo de cada minuto te deje 15-20 s de descanso; si llegas justo, baja las reps.';
    case 'interval':
      return 'Que te sobren ~30 s en cada intervalo; si acabas al límite, baja el ritmo en el siguiente.';
    case 'risingInterval':
    case 'risingLoadInterval':
      return 'Para en la primera ronda que de verdad no completes dentro del tiempo.';
    default:
      return '';
  }
}

/** Frase corta para el resumen del dia cuando el objetivo del WOD se ajusto a los resultados del atleta. */
function calibrationReason(t: NonNullable<SessionBlockResult['wodTarget']>): string | undefined {
  if (t.calibration === undefined) return undefined;
  const pct = Math.round(Math.abs(t.calibration - 1) * 100);
  if (pct === 0) return undefined;
  // En tiempo, un objetivo mas largo es mas holgado; en rondas/reps, uno mas bajo.
  const easier = t.unit === 'seconds' ? t.calibration > 1 : t.calibration < 1;
  return `El objetivo del WOD está calibrado con tus últimos WODs en Rx: ~${pct}% ${easier ? 'más holgado' : 'más exigente'} que la estimación base del motor.`;
}

/** Nombre en español de la familia de fuerza que el accesorio complementa. */
const STRENGTH_FAMILY_LABEL: Record<StrengthFamily, string> = { lower: 'tren inferior', push: 'empuje', pull: 'tirón' };

/** Proyecta un `WodTarget` a la forma inline que guarda el bloque (sin la frase, que ya va en `notes`). */
function wodTargetField(t: WodTarget | null): SessionBlockResult['wodTarget'] | undefined {
  if (!t) return undefined;
  return { scoreType: t.scoreType, unit: t.unit, low: t.low, high: t.high, display: t.display, calibration: t.calibration };
}

/** Que tag de cooldown.ts encaja mejor con cada patron de fuerza del dia (ver buildCooldownBlock). */
const COOLDOWN_TAG_BY_PATTERN: Partial<Record<MovementPattern, string>> = {
  squat: 'especifico-squat',
  lunge: 'especifico-squat',
  hinge: 'especifico-hinge',
  verticalPush: 'especifico-strength',
  horizontalPush: 'especifico-strength',
  olyLift: 'especifico-oly',
};

type StrengthSchemeStyle = 'straightSets' | 'ascendingLadder' | 'volumeSets' | 'emom';

const STRENGTH_SCHEME_LABEL: Record<StrengthSchemeStyle, string> = {
  straightSets: 'Series rectas',
  ascendingLadder: 'Rampa ascendente',
  volumeSets: 'Volumen de acumulación',
  emom: 'E2MOM 10 min — carga creciente',
};

/** La rampa "5-3-1": reps de cada serie y qué fracción de la carga final lleva (la última es la serie de trabajo). */
const STRENGTH_RAMP_STEPS = [
  { reps: 5, fraction: 0.87 },
  { reps: 3, fraction: 0.94 },
  { reps: 1, fraction: 1 },
] as const;

const STRENGTH_SCHEME_NOTE: Record<StrengthSchemeStyle, string> = {
  straightSets: '',
  ascendingLadder: 'Las primeras series son de aproximación — sube la carga en cada una hasta la serie final, la que de verdad cuenta.',
  volumeSets: 'Serie de volumen a intensidad moderada para construir base de trabajo — prioriza completar todas las repeticiones sin fallar.',
  emom: '',
};

/**
 * Estilo "E2MOM de carga creciente" (patron muy frecuente en la programacion real de PushJerk, p.ej.
 * "10 min E2MOM: 4 bench press + 2 strict pull-ups; empieza en ~55% y sube 5% cada ronda"): cada 2 min,
 * un levantamiento principal con la carga subiendo cada ronda y un companero antagonista sin carga.
 * Solo empuje y sentadilla (el companero clasico es tiron vertical / flexion) y solo semanas 1-2.
 */
const STRENGTH_EMOM_PARTNER: Partial<Record<MovementPattern, { id: string; reps: string }>> = {
  horizontalPush: { id: 'strict-pull-up', reps: '3-5' },
  verticalPush: { id: 'strict-pull-up', reps: '3-5' },
  squat: { id: 'push-up', reps: '8-10' },
};
/** Solo las versiones "normales": una rampa de carga no tiene sentido sobre pausas, tempos, cajas ni variantes de accesorio. */
const STRENGTH_EMOM_LIFTS = new Set([
  'back-squat',
  'front-squat',
  'bench-press',
  'close-grip-bench-press',
  'incline-bench-press',
  'strict-press',
  'push-press',
]);
const STRENGTH_EMOM_ROUNDS = 5;
const STRENGTH_EMOM_STEP = 0.05;
/** Reps del levantamiento principal en el E2MOM por semana del meso (mismo orden que el esquema base: semana 2 mas pesada, menos reps). */
const STRENGTH_EMOM_REPS: Record<1 | 2, number> = { 1: 4, 2: 3 };

/** Un coach no entrena la fuerza siempre igual: rota el estilo de la sesion en vez de series rectas todos los dias. */
/**
 * `preferVolume` (perfil de respuesta): si el levantamiento de hoy viene estancado en el historial
 * de PRs, se sube la probabilidad de un dia de volumen — mas tonelaje semanal es la primera
 * respuesta razonable a una meseta. Sigue siendo probabilistico: el lift no queda condenado a
 * volumen ligero perpetuo, sigue viendo dias de intensidad.
 */
function pickStrengthSchemeStyle(week: 1 | 2 | 3 | 4, preferVolume = false, allowEmom = false): StrengthSchemeStyle {
  if (week === 4) return rng() < 0.5 ? 'straightSets' : 'volumeSets';
  const roll = rng();
  // E2MOM: ~25% de los dias donde aplica (levantamiento estandar de empuje/sentadilla en semanas 1-2, con
  // companero disponible). Sube respecto al reparto libre porque el filtro de variantes lo deja en pocos dias.
  if (allowEmom && roll >= 0.75) return 'emom';
  if (preferVolume) {
    if (roll < 0.35) return 'straightSets';
    if (roll < 0.55) return 'ascendingLadder';
    return 'volumeSets';
  }
  if (roll < 0.55) return 'straightSets';
  if (roll < 0.8) return 'ascendingLadder';
  return 'volumeSets';
}

/**
 * Notacion de tempo real (ej. "3011", "10X0"): excentrica-pausa abajo-concentrica-pausa arriba,
 * "X"/"x" en cualquier posicion significa maxima velocidad. Un solo formateador en vez de una frase
 * escrita a mano por valor (como hacia el antiguo STRENGTH_SCHEME_NOTE.tempoWork) para que cualquier
 * notacion nueva se explique sola.
 */
const TEMPO_PHASE_LABELS = ['bajando', 'pausa abajo', 'subiendo', 'pausa arriba'] as const;

function describeTempoNotation(tempo: string): string {
  return tempo
    .split('')
    .map((char, i) => {
      const label = TEMPO_PHASE_LABELS[i];
      const isPause = i === 1 || i === 3;
      if (char.toUpperCase() === 'X') return isPause ? `${label} explosiva` : `máxima velocidad ${label}`;
      const seconds = Number(char);
      return isPause && seconds === 0 ? `sin ${label}` : `${seconds}s ${label}`;
    })
    .join(', ');
}

/**
 * El pool de tempos disponibles lo decide la fase (semana 1-2 acumulacion/intensificacion pide
 * control excentrico; semana 3 pico pide velocidad concentrica); semana 4 (descarga) no usa tempo,
 * anadir exigencia tecnica justo cuando toca bajar la demanda iria contra el proposito de esa semana.
 */
const TEMPO_POOL_BY_WEEK: Record<1 | 2 | 3, string[]> = {
  1: ['3011', '4010', '2020'],
  2: ['3011', '4010', '2020'],
  3: ['10X0', '20X0'],
};

const TEMPO_BASE_CHANCE_BY_WEEK: Record<1 | 2 | 3, number> = { 1: 0.35, 2: 0.25, 3: 0.12 };
/** Cuando el dia ya prioriza un patron (punto debil u objetivo activo), el coach recurre al tempo con mas frecuencia — reforzar control justo en el movimiento que ya le importa hoy, no un porcentaje desconectado del resto de decisiones del dia. */
const TEMPO_FOCUS_CHANCE = 0.6;

function pickTempoForDay(params: {
  week: 1 | 2 | 3 | 4;
  hasWeakPointFocus: boolean;
  hasGoalFocus: boolean;
  readinessIsLow: boolean;
}): string | undefined {
  const { week, hasWeakPointFocus, hasGoalFocus, readinessIsLow } = params;
  // Un test necesita un maximo real (sin cadencia impuesta) y una descarga busca bajar la demanda,
  // no anadir exigencia tecnica — en ambos casos el tempo no aplica, sea cual sea el resto de senales.
  if (week === 4 || readinessIsLow) return undefined;
  const chance = hasWeakPointFocus || hasGoalFocus ? Math.max(TEMPO_BASE_CHANCE_BY_WEEK[week], TEMPO_FOCUS_CHANCE) : TEMPO_BASE_CHANCE_BY_WEEK[week];
  if (rng() >= chance) return undefined;
  const pool = TEMPO_POOL_BY_WEEK[week];
  return pool[Math.floor(rng() * pool.length)];
}

export type TestDayFocus = 'strength' | 'oly' | null;

/**
 * Un coach testea maximos de vez en cuando, no solo en el WOD benchmark — concentrado en la semana
 * pico. Pero nunca testea fuerza maxima y el levantamiento completo de oly el mismo dia (demasiada
 * fatiga de golpe para un test real), asi que es una unica tirada que reparte la misma probabilidad
 * total de antes (35%) entre los dos focos en vez de dejar que compitan de forma independiente.
 */
function resolveTestDayFocus(week: 1 | 2 | 3 | 4): TestDayFocus {
  if (week !== 3) return null;
  const roll = rng();
  if (roll < 0.175) return 'strength';
  if (roll < 0.35) return 'oly';
  return null;
}

function resolveStrengthPR(movement: Movement, prs: PersonalRecords, variantPrs?: VariantPersonalRecords): number {
  const variant = resolveVariantPR(movement, variantPrs);
  if (variant !== undefined) return variant;
  const key = resolveStrengthPRKey(movement);
  return key ? prs[key] : prs.backSquat;
}

function resolveOlyPR(movement: Movement, prs: PersonalRecords, family: OlyFamily, variantPrs?: VariantPersonalRecords): number {
  const variant = resolveVariantPR(movement, variantPrs);
  if (variant !== undefined) return variant;
  if (movement.id === 'clean-and-jerk' || movement.id.includes('jerk')) return prs.cleanAndJerk;
  return family === 'snatch' ? prs.snatch : prs.clean;
}

interface GoalPreference {
  movementId?: string;
  preferChance: number;
  /** Progreso (0-1) del objetivo hacia su fecha, usado para intensificar gradualmente el sesgo. */
  progress: number;
  /** El objetivo concreto que gano la prioridad hoy, si alguno aplico. */
  goal?: Goal;
  /** true cuando hay evidencia real (no solo paso del calendario) de que el objetivo va por detras — ver isGoalBehindSchedule. */
  behindSchedule: boolean;
}

/**
 * Puede haber varios objetivos concurrentes que apliquen al mismo bloque (p.ej. dos objetivos de
 * tipo oly). Un coach real prioriza el mas urgente: el que tiene la fecha limite mas cercana.
 */
function goalPreference(
  goals: Goal[],
  appliesTo: (movement: Movement) => boolean,
  history: SessionHistoryEntry[],
  prs?: Partial<PersonalRecords>,
): GoalPreference {
  const goal = pickPriorityGoal(goals, (g) => {
    if (!g.movementId) return false;
    const movement = getMovementById(g.movementId);
    return Boolean(movement && appliesTo(movement));
  });
  if (!goal || !goal.movementId) return { preferChance: 0, progress: 0, behindSchedule: false };

  const progress = getGoalProgress(goal, history, undefined, prs);
  const behindSchedule = isGoalBehindSchedule(goal, history, undefined, prs);
  const base = goal.emphasis === 'intensivo' ? 0.9 : 0.6;
  const ramped = goal.emphasis === 'intensivo' ? 0.95 : 0.75;
  // Ir por detras de verdad pesa mas que el enfasis elegido: un objetivo "moderado" que se esta
  // quedando atras se prioriza como si fuera intensivo, no se espera a que el calendario lo fuerce solo.
  const preferChance = behindSchedule ? Math.max(base + (ramped - base) * progress, 0.9) : base + (ramped - base) * progress;
  return { movementId: goal.movementId, preferChance, progress, goal, behindSchedule };
}

/** A partir del ultimo tercio antes de la fecha del objetivo, un enfasis "moderado" empieza a comportarse como "intensivo" — o en cuanto hay evidencia real de que el objetivo va por detras, sea cual sea el enfasis elegido. */
function actsIntensive(goal: Goal, progress: number, behindSchedule: boolean): boolean {
  return goal.emphasis === 'intensivo' || progress > 0.66 || behindSchedule;
}

/** Mismos 4 patrones que rotan por dia de entreno (ver periodization.ts) — se reutiliza aqui como pool de sustitucion cuando el patron del dia esta marcado como molesto. */
const STRENGTH_SUBSTITUTE_PATTERNS: MovementPattern[] = ['squat', 'hinge', 'verticalPush', 'horizontalPush'];

function buildStrengthBlock(
  dayPlan: DayPlan,
  week: 1 | 2 | 3 | 4,
  prs: PersonalRecords,
  recentIds: Set<string>,
  goals: Goal[],
  acwrZone: AcwrZone,
  acwrColdStart: boolean,
  isTestDay: boolean,
  history: SessionHistoryEntry[],
  avoidedPatterns: Set<MovementPattern>,
  rampFactor: number,
  variantPrs: VariantPersonalRecords | undefined,
  readinessCheck: ReadinessCheck | undefined,
  date: Date,
  trainingDaysPerWeek: 3 | 4 | 5 | 6,
  imbalanceBias: ImbalanceBias,
  painReintro: Map<MovementPattern, number>,
  patternFatigue: Map<MovementPattern, PatternFatigue>,
  responseProfile: ResponseProfile,
  /** Patron que el planificador de microciclo reservo para hoy (ver weekPlan.ts); null si no hay macro/plan. */
  plannedPattern: MovementPattern | null,
  /** Dosis del dia (progresion intra-fase x onda de intensidad) — ver `DayDose`. */
  dose: DayDose,
  /**
   * Movimiento bloqueado para hoy por `planWeekLocks` (ver AthleteProfile.weeklyLocks) — si es
   * valido (existe, patron no evitado por dolor), se usa tal cual y se salta toda la eleccion de
   * patron/movimiento de aqui abajo; la carga sigue calculandose fresca como siempre. Null/undefined
   * o invalido -> comportamiento normal, sin bloqueo.
   */
  lockedMovementId?: string,
  /**
   * Split semanal (ver `weekPlan.allocateSplitPatterns`): el patron del dia es fijo, asi que un objetivo atrasado ya
   * no lo cambia (solo elige la variante dentro del patron, y el dia libre de la semana le da prioridad), y el
   * complemento (A2) sale siempre y progresa con la semana del meso.
   */
  split?: { complement?: ComplementProgression },
): { blocks: SessionBlockResult[]; pattern: MovementPattern; reasons: string[] } {
  const responseBias = clampResponseBias(responseProfile.rpe.bias);
  const rpeAutoreg = getRpeAutoregFactor(history, date, responseProfile.rpe.reliability);
  const readiness = getReadinessFactor(readinessCheck);
  const autoregFactor =
    combineAutoregFactors(getAutoregFactor(acwrZone), rpeAutoreg.factor, readiness.factor, responseBias) * rampFactor;
  const rampNote = rampFactor < 1 ? ' Rampa de vuelta activa — carga reducida a propósito mientras coges ritmo de nuevo.' : '';
  const autoregNote = [getAutoregNote(acwrZone, acwrColdStart), rpeAutoreg.note, readiness.note].filter(Boolean).join(' ') || undefined;
  const isStrengthGoal = goals.some((g) => g.type === 'elevar-fuerza' || g.type === 'subir-pr');
  const pref = isStrengthGoal
    ? goalPreference(goals, (m) => strengthMovements.some((s) => s.id === m.id), history, prs)
    : { preferChance: 0, progress: 0, behindSchedule: false };
  // Perfil de respuesta: un lift del objetivo que viene progresando despacio (o retrocediendo)
  // recibe algo mas de frecuencia para desbloquearlo — solo si el motor ya se fia del perfil.
  let responseTag = '';
  if (pref.movementId) {
    const prKey = (() => {
      const mv = getMovementById(pref.movementId!);
      return mv ? (resolveStrengthPRKey(mv) ?? resolveVariantPRKey(mv)) : undefined;
    })();
    const tier = prKey ? liftTierFor(responseProfile, prKey) : null;
    if (tier === 'lento' || tier === 'regresion') {
      pref.preferChance = Math.min(0.95, pref.preferChance + STALLED_LIFT_FREQ_BONUS);
      responseTag =
        tier === 'regresion'
          ? ' Este levantamiento ha retrocedido últimamente — le damos más frecuencia para recuperar terreno.'
          : ' Este levantamiento progresa despacio en tu historial — más frecuencia para desbloquearlo.';
    }
  }

  // Movimiento bloqueado por la planificacion semanal (ver AthleteProfile.weeklyLocks): valido solo
  // si existe y su patron no esta evitado por un aviso de dolor nuevo desde que se bloqueo la semana
  // — nunca se fuerza un movimiento contraindicado, ese dia se decide como si no hubiera bloqueo.
  // Un movimiento de mancuernas (Dumbbell Bench Press) nunca es el levantamiento principal de fuerza: su carga se calcula como un % del
  // 1RM de la barra, y con una mancuerna en cada mano ese número es absurdo (62,5 kg «c/u»). Un bloqueo antiguo que lo traiga se ignora.
  const lockedMovement = lockedMovementId && !PER_DUMBBELL_ACCESSORY_IDS.has(lockedMovementId) ? getMovementById(lockedMovementId) : undefined;
  const lockedValid = Boolean(lockedMovement && !avoidsMovement(avoidedPatterns, lockedMovement));

  let pattern: MovementPattern;
  let movement: Movement;
  let weakPointTag = '';
  let painTag = '';
  let imbalanceTag = '';

  if (lockedValid) {
    movement = lockedMovement!;
    pattern = movement.pattern;
  } else {
    // Base: lo que reservo el planificador de microciclo para este dia; si no hay plan, el ciclo natural.
    pattern = plannedPattern ?? dayPlan.strengthPattern;
    // Si el objetivo va claramente por detras de su calendario (no solo "se acerca la fecha"), se
    // fuerza todos los dias que apliquen, no solo en los dias de enfasis alternos — un atleta que se
    // esta quedando atras de verdad no puede esperar a que le toque el turno.
    const goalForcedPattern = Boolean(
      pref.movementId &&
        pref.goal &&
        actsIntensive(pref.goal, pref.progress, pref.behindSchedule) &&
        (pref.behindSchedule || isEmphasisDay(dayPlan.trainingDayIndex)),
    );
    if (goalForcedPattern && !(split && plannedPattern)) {
      pattern = getMovementById(pref.movementId!)!.pattern;
    } else if (!plannedPattern) {
      // Sin plan de semana: se decide el patron dia a dia como antes. Con plan, el reparto ya
      // equilibro la semana (incluido el sesgo por estancamiento del perfil de respuesta) y esta
      // cadena reactiva se salta — pelearia contra una eleccion deliberada.
      // Antes de mirar puntos debiles a largo plazo, se corrige un desequilibrio real de la semana en
      // curso (p.ej. horizontalPush lleva 7 dias a cero mientras otro patron ya va por 2+) — el ciclo
      // natural de 4 patrones deja huecos estructurales para atletas de 3 o 6 dias/semana, y esto pesa
      // mas que el sesgo probabilistico de un punto flaco: no es una posibilidad, es un hueco real ya
      // confirmado en el historial de esta semana.
      // Un patron en reintroduccion progresiva (aviso de molestia recien retirado) o sobrecargado esta
      // semana (fatiga de zona) no se usa para forzar frecuencia extra: tras semanas evitandolo saldra
      // como "hueco" y como punto flaco, pero lo que toca es volver poco a poco / dejar asimilar, no
      // meterle un dia de mas. El ciclo natural si puede caer en el — a carga reducida (ver factores
      // reintroFactor / fatigueFactor mas abajo).
      const blockedForBias = (p: MovementPattern) => painReintro.has(p) || isPatternOvercooked(patternFatigue, p);
      const weeklyGapPattern = weeklyUnderTrainedPattern(history, date, expectedStrengthSessionsPerWeek(trainingDaysPerWeek));
      if (weeklyGapPattern && !blockedForBias(weeklyGapPattern)) {
        pattern = weeklyGapPattern;
        weakPointTag = ' Esta semana no había tocado este patrón todavía — se corrige antes de que se acumule el hueco.';
      } else {
        // Prioridad, en orden: un patron cuyo levantamiento raiz lleva estancado/en caida en el
        // historial real de PRs (señal concreta, no probabilistica) y, si no, el peor valorado por
        // `computeWeakPoints` (RPE/escalado/tendencia). Ninguno se aplica el 100% de las veces — un
        // coach da mas frecuencia al punto flaco, no reconstruye la semana entera alrededor de el.
        const stalledPattern = stalledStrengthPattern(responseProfile);
        const weakPattern = weakestUntrainedStrengthPattern(computeWeakPoints(history), history, date);
        if (stalledPattern && !blockedForBias(stalledPattern) && rng() < WEAK_POINT_BIAS_CHANCE) {
          pattern = stalledPattern;
          weakPointTag = ' Este patrón lleva estancado en tu historial de PRs — prioridad de frecuencia para desbloquearlo.';
        } else if (weakPattern && !blockedForBias(weakPattern) && rng() < WEAK_POINT_BIAS_CHANCE) {
          pattern = weakPattern;
          weakPointTag = ' Prioridad extra hoy: este patrón lleva estancado, le damos más frecuencia.';
        }
      }
    }
    // Nunca dos dias de fuerza seguidos con el mismo patron, ni siquiera con un objetivo atrasado
    // forzandolo: mas frecuencia a lo largo de la semana si, pero "deadlift lunes y deadlift miercoles"
    // no es lo que hace un coach. El objetivo ya se lleva su cuota de dias por el reparto de semana.
    pattern = avoidPatternRepeat(pattern, history, date, split && plannedPattern ? 1 : 2);

    // Si el patron de hoy coincide con un aviso de molestia activo, se sustituye por otro de los 4
    // patrones habituales que no este marcado — un coach real no ignora un aviso de dolor solo
    // porque "hoy tocaba" ese movimiento.
    if (avoidedPatterns.has(pattern)) {
      const substitute = STRENGTH_SUBSTITUTE_PATTERNS.find((p) => p !== pattern && !avoidedPatterns.has(p));
      if (substitute) {
        painTag = ` Cambiado de ${pattern === 'squat' ? 'sentadilla' : pattern === 'hinge' ? 'bisagra de cadera' : pattern === 'verticalPush' ? 'press vertical' : 'press horizontal'} — tienes un aviso de molestia activo que lo evita.`;
        pattern = substitute;
      }
    }

    const candidates = getMovementsByBlock('strength').filter((m) => m.pattern === pattern && !PER_DUMBBELL_ACCESSORY_IDS.has(m.id));

    // Sesgo de desbalance: dentro del patron que ya toca hoy, inclina hacia el levantamiento
    // infra-desarrollado de un par en desbalance. Solo si ningun objetivo reclama movimiento y
    // ninguna correccion de patron (hueco semanal / punto debil) ha actuado — es el ajuste mas fino,
    // cede ante todo lo demas y no genera una segunda nota de "prioridad".
    let preferId = pref.movementId;
    let preferChance = pref.preferChance;
    if (!pref.movementId && weakPointTag === '' && !painReintro.has(pattern) && !isPatternOvercooked(patternFatigue, pattern)) {
      const imbId = imbalanceBias.strengthLiftIds.find((id) => candidates.some((c) => c.id === id));
      if (imbId) {
        preferId = imbId;
        preferChance = IMBALANCE_BIAS_CHANCE;
        imbalanceTag = ' Hoy priorizamos este levantamiento: va flojo respecto a otro de su grupo y lo equilibramos.';
      }
    }
    // El objetivo sesga hacia SU levantamiento, pero no hasta el punto de que salga el mismo lift
    // literal todos los dias del patron: se acota a 0.7 para que ~1 de cada 3 dias rote a otra variante
    // (sumo / deficit / RDL / rack pull para un objetivo de peso muerto — todas cuentan para su PR raiz).
    const movementPreferChance = Math.min(preferChance, 0.7);
    const picked = pickVariedWithPreference(candidates, recentIds, preferId, movementPreferChance);
    if (!picked) return { blocks: [], pattern, reasons: [] };
    movement = picked;
  }

  // Reintroduccion progresiva: si el patron final de hoy sale de un aviso de molestia retirado hace
  // poco, la carga vuelve en rampa (0.6 -> 1.0 en PAIN_REINTRO_WEEKS) en vez de saltar al 100%.
  const reintroFactor = getPainReintroFactor(painReintro, [pattern]);
  const reintroNote =
    reintroFactor < 1 ? ' Reintroducción progresiva tras tu aviso de molestia — la carga de este patrón vuelve poco a poco, no de golpe.' : '';

  // Fatiga de zona: si este patron acumula bastante mas carga que su norma esta semana (ACWR por
  // patron), se baja algo el peso — puntual y acotado, encima ya actua el ACWR global.
  const fatigueFactor = getPatternFatigueFactor(patternFatigue, [pattern]);
  const fatigueNote =
    fatigueFactor < 1 ? ' Este patrón lleva bastante carga esta semana — bajamos algo el peso para que la zona asimile.' : '';

  // Perfil de respuesta: ¿el levantamiento concreto de hoy viene estancado? (puede diferir del del objetivo)
  const todayLiftKey = resolveStrengthPRKey(movement) ?? resolveVariantPRKey(movement);
  const todayLiftStalled = todayLiftKey
    ? liftTierFor(responseProfile, todayLiftKey) === 'lento' || liftTierFor(responseProfile, todayLiftKey) === 'regresion'
    : false;

  // Perfil de respuesta: calibracion de carga de la serie de trabajo de ESTE levantamiento. Si el
  // atleta ha registrado series reales ("hice X kg x Y @ RPE Z"), se usa el factor por e1RM medido
  // (mas preciso); si no, el cualitativo del feedback de la 1ª serie. Ambos acotados; 1 = sin efecto.
  const loadCalibFactor = perLiftLoadFactor(responseProfile, todayLiftKey);
  const calibFactor = loadCalibFactor !== 1 ? loadCalibFactor : setFeelLoadFactor(responseProfile, todayLiftKey);
  // Progresión por resultados (engine/progression.ts): empuje acotado por encima de la calibración, por tus últimas sesiones de este levantamiento.
  const progressionFactor = liftProgressionFactor(responseProfile.progression, todayLiftKey);
  const setFeelFactor = calibFactor * progressionFactor;
  const setFeelNote =
    loadCalibFactor !== 1
      ? ` Ajustado a tu 1RM estimado por las series reales que registraste en este levantamiento (${loadCalibFactor > 1 ? 'ibas sobrado, subimos' : 'venías justo, bajamos'}).`
      : calibFactor < 1
        ? ' Tus valoraciones de la primera serie en este levantamiento venían pesadas — ajustamos la carga un pelín a la baja.'
        : calibFactor > 1
          ? ' Tus valoraciones de la primera serie en este levantamiento venían sobradas — subimos la carga un pelín.'
          : '';
  const progressionNoteText = progressionNote(progressionFactor);
  // Perfil de respuesta: si el atleta viene perdiendo peso corporal, menos margen de recuperacion — carga algo mas baja.
  const bwFactor = bodyweightLoadFactor(responseProfile);
  const bwNote =
    bwFactor < 1 ? ' Vienes perdiendo peso corporal — bajamos un poco la carga hasta que se estabilice.' : '';

  const currentPR = resolveStrengthPR(movement, prs, variantPrs);
  const goalTag =
    pref.movementId && movement.id === pref.movementId
      ? pref.behindSchedule
        ? ' Vas por detrás de tu objetivo — le damos más peso hasta que te pongas al día.'
        : ' Prioridad por tu objetivo activo.'
      : '';

  if (isTestDay) {
    const testLoadKg = roundToNearestPlate(currentPR);
    const testReintroNote = reintroFactor < 1 ? ' Vienes de una molestia en este patrón — si no lo notas al 100%, plantéate posponer el test unos días.' : '';
    const testReasons = collectReasons(weakPointTag, imbalanceTag, painTag, testReintroNote, fatigueNote, rampNote, readiness.isLow ? READINESS_TEST_POSTPONE_NOTE : undefined);
    return {
      blocks: [
        {
          block: 'strength',
          movementId: movement.id,
          format: 'Test 1RM',
          reps: '1',
          loadKg: testLoadKg,
          logAsSingle: true,
          notes: `Test de fuerza máxima — calienta con aproximaciones y busca un nuevo máximo a 1 rep. Referencia: ${testLoadKg} kg.${goalTag}${testReintroNote}${readiness.isLow ? READINESS_TEST_POSTPONE_NOTE : ''}`,
        },
      ],
      pattern,
      reasons: testReasons,
    };
  }

  // Superserie: el A2 se empareja con el levantamiento principal (bench + remo, press + laterales…).
  // Nunca en un dia de test. Los 3 estilos de esquema comparten el mismo A2.
  const supersetEntry = buildStrengthSuperset(pattern, week, movement.id, recentIds, avoidedPatterns, split?.complement);
  const withSuperset = (main: SessionBlockResult): SessionBlockResult[] => (supersetEntry ? [main, supersetEntry] : [main]);

  const scheme = STRENGTH_WEEK_SCHEMES[week];
  // Dosis del dia sobre las series: nunca menos de 2 ni mas de 2 por encima del esquema base.
  const setsFor = (base: number): number => Math.min(base + 2, Math.max(2, Math.round(base * dose.strengthSets)));
  // E2MOM solo con companero antagonista disponible (sin dolor en su patron) y un PR de referencia.
  const emomPartner = STRENGTH_EMOM_PARTNER[pattern];
  const emomPartnerMovement = emomPartner ? getMovementById(emomPartner.id) : undefined;
  const allowEmom =
    week <= 2 &&
    currentPR > 0 &&
    STRENGTH_EMOM_LIFTS.has(movement.id) &&
    emomPartnerMovement !== undefined &&
    !avoidedPatterns.has(emomPartnerMovement.pattern);
  const style = pickStrengthSchemeStyle(week, todayLiftStalled, allowEmom);
  const styleNote = STRENGTH_SCHEME_NOTE[style];
  // La rampa ascendente ya construye hacia una serie casi maxima — ningun documento real prescribe
  // tempo lento justo ahi, asi que solo straightSets/volumeSets son candidatas.
  const tempo =
    style === 'ascendingLadder' || style === 'emom'
      ? undefined
      : pickTempoForDay({
          week,
          hasWeakPointFocus: Boolean(weakPointTag),
          hasGoalFocus: Boolean(goalTag),
          readinessIsLow: readiness.isLow,
        });
  const tempoNote = tempo ? ` Tempo ${tempo} — ${describeTempoNotation(tempo)}.` : '';
  // La nota del bloque se queda con lo específico de ESTE levantamiento (esquema, estilo, objetivo,
  // tempo, y las causas cortas de que el peso se desvíe: sensación previa, rampa, reintro, fatiga).
  // El "por qué hoy" de la sesión entera (ACWR/RPE/readiness, punto débil, desbalance, peso
  // corporal, perfil de respuesta) va SOLO a `coachReasons` — ver el resumen "Avisos del coach".
  const notes = `${scheme.coachNote}${styleNote ? ` ${styleNote}` : ''}${goalTag}${setFeelNote}${progressionNoteText}${painTag}${reintroNote}${fatigueNote}${rampNote}${tempoNote}`;
  const reasons = collectReasons(responseTag, setFeelNote, progressionNoteText, bwNote, weakPointTag, imbalanceTag, painTag, reintroNote, fatigueNote, rampNote, autoregNote, tempoNote);

  if (style === 'emom' && emomPartner && emomPartnerMovement && (week === 1 || week === 2)) {
    const reps = STRENGTH_EMOM_REPS[week];
    const startPercent = scheme.percent - STRENGTH_EMOM_STEP * (STRENGTH_EMOM_ROUNDS - 1) * 0.75;
    const factors = autoregFactor * reintroFactor * fatigueFactor * setFeelFactor * bwFactor * (dose.hardLoad ?? 1);
    const loads = Array.from({ length: STRENGTH_EMOM_ROUNDS }, (_, i) =>
      roundToNearestPlate(currentPR * (startPercent + STRENGTH_EMOM_STEP * i) * factors),
    );
    const format = STRENGTH_SCHEME_LABEL.emom;
    const emomNotes =
      `${scheme.coachNote} Cada 2 min durante 10 min (${STRENGTH_EMOM_ROUNDS} rondas): ${reps} reps de ${movement.name} + ${emomPartner.reps} de ${emomPartnerMovement.name}; ` +
      `descansa lo que sobre del intervalo. La carga sube cada ronda: ${loads.map((l, i) => `R${i + 1} ${l} kg`).join(' · ')}. ` +
      `Si una ronda te obliga a ir al fallo, repite el peso de la anterior en vez de subir.${goalTag}${setFeelNote}${progressionNoteText}${painTag}${reintroNote}${fatigueNote}${rampNote}`;
    return {
      blocks: [
        { block: 'strength', movementId: movement.id, format, sets: STRENGTH_EMOM_ROUNDS, reps: String(reps), loadKg: loads[loads.length - 1], notes: emomNotes },
        { block: 'strength', movementId: emomPartnerMovement.id, format, sets: STRENGTH_EMOM_ROUNDS, reps: emomPartner.reps, notes: `Compañero del E2MOM: ${emomPartner.reps} reps en cada ronda, mismo intervalo que el levantamiento principal.` },
      ],
      pattern,
      reasons,
    };
  }

  if (style === 'ascendingLadder') {
    const topPercent = Math.min(scheme.percent + 0.08, 0.92);
    const topKg = roundToNearestPlate(currentPR * topPercent * autoregFactor * reintroFactor * fatigueFactor * setFeelFactor * bwFactor * (dose.hardLoad ?? 1));
    return {
      blocks: withSuperset({
        block: 'strength',
        movementId: movement.id,
        format: STRENGTH_SCHEME_LABEL.ascendingLadder,
        sets: 3,
        reps: '5-3-1',
        loadKg: topKg,
        // Una ola: 5 reps con ~87 % de la carga final, 3 con ~94 % y 1 con la final (la que cuenta).
        setPlan: STRENGTH_RAMP_STEPS.map((step) => ({ reps: step.reps, kg: step.fraction === 1 ? topKg : roundToNearestPlate(topKg * step.fraction) })),
        notes,
      }),
      pattern,
      reasons,
    };
  }

  if (style === 'volumeSets') {
    const volumePercent = Math.max(scheme.percent - 0.12, 0.45);
    return {
      blocks: withSuperset({
        block: 'strength',
        movementId: movement.id,
        format: STRENGTH_SCHEME_LABEL.volumeSets,
        sets: setsFor(scheme.sets + 1),
        reps: String(scheme.reps + 4),
        loadKg: roundToNearestPlate(currentPR * volumePercent * autoregFactor * reintroFactor * fatigueFactor * setFeelFactor * bwFactor * dose.strengthLoad * (dose.hardLoad ?? 1)),
        notes,
        ...(tempo ? { tempo } : {}),
      }),
      pattern,
      reasons,
    };
  }

  const loadKg = roundToNearestPlate(currentPR * scheme.percent * autoregFactor * reintroFactor * fatigueFactor * setFeelFactor * bwFactor * dose.strengthLoad * (dose.hardLoad ?? 1));
  return {
    blocks: withSuperset({
      block: 'strength',
      movementId: movement.id,
      sets: setsFor(scheme.sets),
      reps: String(scheme.reps),
      loadKg,
      notes,
      ...(tempo ? { tempo } : {}),
    }),
    pattern,
    reasons,
  };
}

/**
 * Drills de recepcion por familia — el primer del complejo cuando un desbalance `direction: 'high'`
 * dice que el limite es recibir abajo (ver `getImbalanceBias`). El snatch tiene versiones de
 * recepcion puras en el catalogo; el clean no (se apoya solo en el sesgo hacia el lift completo).
 */
const RECEIVING_PRIMER_IDS: Record<OlyFamily, string[]> = {
  snatch: ['snatch-balance', 'overhead-squat'],
  clean: [],
};

/**
 * Factor de carga del primer del complejo sobre el % del esquema, segun su tipo — un tiron o un
 * hang NO es un drill ligero, se hace casi al peso del levantamiento; solo los tecnicos puros
 * (muscle, tall, tres posiciones) van de verdad ligeros. El `0.75` plano de antes dejaba, p.ej.,
 * un hang clean en ~46% del PR, que no tiene sentido (deberia rondar 60-70%).
 */
function primerLoadFactor(primerId: string): number {
  if (/pull|deadlift/.test(primerId)) return 1.0; // clean/snatch pull, high-pull, deadlift — como el lift
  if (primerId.includes('hang')) return 0.9; // hang clean/snatch (from / above knee)
  if (/balance|overhead-squat|dip-drill/.test(primerId)) return 0.9; // trabajo de recepcion
  return 0.7; // muscle, tall, tres-posiciones... — drill tecnico ligero de verdad
}

/**
 * Tracción por encima del levantamiento tras el trabajo principal de oly (patrón Mayhem/haltero): el
 * día de oly del macro no es solo "haz el lift", cierra con un tirón/deadlift sobrecargado que
 * refuerza la posición y el timing de la primera y segunda tirada. Semana 4 (descarga) y días con
 * foco de recepción no lo llevan.
 */
const OLY_PULL_IDS: Record<OlyFamily, string[]> = {
  // Sin snatch/clean deadlift: el atleta prefiere el muscle snatch / muscle clean, que ahora salen más como primer del complejo
  // (ver `OLY_PRIMER_MUSCLE_CHANCE`). El tirón sobrecargado se queda en pull y high-pull.
  snatch: ['snatch-pull', 'snatch-high-pull'],
  clean: ['clean-pull', 'clean-high-pull'],
};

/**
 * Probabilidad de que el primer técnico del complejo sea el MUSCLE (snatch o clean) en cada semana del meso. El sesgo semanal
 * original lo dejaba solo en las semanas 1 y 4 entre otros siete drills; aquí se adelanta (no es todo el tiempo: el resto de
 * drills —tall, power, hang, balance— siguen entrando) y también aparece, menos, en power y en levantamiento completo.
 */
const OLY_PRIMER_MUSCLE_CHANCE: Record<1 | 2 | 3 | 4, number> = { 1: 0.6, 2: 0.5, 3: 0.3, 4: 0.7 };

/** % del PR del levantamiento al que se hace la tracción, por semana de meso (0 = no se programa). */
const OLY_PULL_PERCENT: Record<1 | 2 | 3 | 4, number> = { 1: 0.9, 2: 0.95, 3: 1.05, 4: 0 };

/**
 * El primer del complejo de oly PROGRESA con la semana del meso (patrón Mayhem/halterofilia): el
 * bloque olímpico deja de sentirse aleatorio y "construye" el levantamiento a lo largo de las 4
 * semanas — posiciones y técnica ancha al principio, recepción y levantamiento completo hacia el
 * pico, técnica ligera en descarga. Es un SESGO: si el pool preferido de la semana queda vacío (pool
 * de movimientos corto, dolor, etc.) se cae a todas las progresiones de la familia.
 */
const OLY_PRIMER_WEEK_BIAS: Record<1 | 2 | 3 | 4, RegExp> = {
  1: /muscle|tall|three-position|pause|sots|drop|panda/,
  2: /power-|hang-|three-position|barski/,
  3: /balance|drop|off-blocks|shrug|^(snatch|clean)$/,
  4: /muscle|tall|pause|three-position/,
};

const OLY_PRIMER_PHASE_NOTE: Record<1 | 2 | 3 | 4, string> = {
  1: ' Fase de posiciones del meso: complejo técnico ancho, carga baja.',
  2: ' Fase power del meso: power + hang + completo, sube algo la carga.',
  3: ' Fase de levantamiento completo: recepción abajo y a intensidad.',
  4: ' Descarga: complejo ligero, foco absoluto en posiciones.',
};

function buildOlyBlock(
  dayPlan: DayPlan,
  week: 1 | 2 | 3 | 4,
  prs: PersonalRecords,
  recentIds: Set<string>,
  goals: Goal[],
  acwrZone: AcwrZone,
  acwrColdStart: boolean,
  isTestDay: boolean,
  history: SessionHistoryEntry[],
  avoidedPatterns: Set<MovementPattern>,
  rampFactor: number,
  variantPrs: VariantPersonalRecords | undefined,
  readinessCheck: ReadinessCheck | undefined,
  date: Date,
  imbalanceBias: ImbalanceBias,
  painReintro: Map<MovementPattern, number>,
  patternFatigue: Map<MovementPattern, PatternFatigue>,
  responseProfile: ResponseProfile,
  /** Familia que el planificador de microciclo reservo para hoy (ver weekPlan.ts); null si no hay macro/plan. */
  plannedFamily: OlyFamily | null,
  /** Dosis del dia — solo se usa `strengthLoad` para que la carga de oly progrese dentro de la fase (el volumen de oly no se toca). */
  dose: DayDose,
  /** true en el ultimo dia de oly de la semana: cierra con un toque ligero de la familia contraria (estilo Day 5 de Mayhem). */
  combined = false,
  /**
   * Movimiento bloqueado para hoy por `planWeekLocks` (ver AthleteProfile.weeklyLocks) — si existe y
   * hoy no hay aviso de dolor que afecte a oly, se usa tal cual (la familia se deriva del propio
   * movimiento) y se salta toda la eleccion de familia/movimiento de aqui abajo; la carga sigue
   * calculandose fresca como siempre.
   */
  lockedMovementId?: string,
  /**
   * Hoy puede salir el levantamiento principal en olas (ver `olyWaves.ts`). Lo decide la sesión: olas = más series, así que no en
   * pico ni taper de una competición, ni en un día ligero, ámbar o con agujetas fuertes (donde ya se recorta el volumen).
   */
  allowWaves = false,
  /** Si hoy toca complejo (el primer día de cada familia de la semana): la librería de la que elegir; null = hoy no (ver `olyComplexes.ts`). */
  complexPool: ComplexPool | null = null,
  /** Complejo bloqueado para hoy por la planificación semanal (`weeklyLocks`): se respeta si sigue en la librería y no está oculto. */
  lockedComplexId?: string,
  /** Series extra del levantamiento principal (y del complejo) cuando el atleta ha subido la dureza de hoy (ver `engine/hardness.ts`). */
  extraSets = 0,
  /** Hoy es el día de Clean & Jerk completo de la semana (ver `MicrocyclePlan.olyJerk`): sale aunque sea una semana técnica y gane el sorteo otra variante. */
  forceCleanJerk = false,
): { blocks: SessionBlockResult[]; reasons: string[] } {
  // El snatch y el clean & jerk cargan hombro y cadera a la vez por naturaleza — no hay una
  // variante "segura" dentro de oly si cualquiera de las dos zonas tiene un aviso activo, asi que
  // ese dia se salta el bloque entero en vez de forzar una sustitucion que no evita el patron real.
  if (avoidedPatterns.has('olyLift')) {
    return { blocks: [], reasons: ['Oly saltado hoy — tienes un aviso de molestia activo que afecta a hombro o cadera.'] };
  }

  const responseBias = clampResponseBias(responseProfile.rpe.bias);
  const rpeAutoreg = getRpeAutoregFactor(history, date, responseProfile.rpe.reliability);
  const readiness = getReadinessFactor(readinessCheck);
  // Reintroduccion progresiva: si un aviso de hombro/cadera se retiro hace poco, el oly (que carga
  // ambas zonas) vuelve en rampa de carga, no de golpe.
  const reintroFactor = getPainReintroFactor(painReintro, ['olyLift']);
  const reintroNote =
    reintroFactor < 1 ? ' Reintroducción progresiva tras tu aviso de molestia — la carga olímpica vuelve poco a poco.' : '';
  // Fatiga de zona: si el trabajo olimpico acumula mucha carga esta semana respecto a su norma, se
  // baja algo el peso para que hombro y cadera asimilen.
  const fatigueFactor = getPatternFatigueFactor(patternFatigue, ['olyLift']);
  const fatigueNote =
    fatigueFactor < 1 ? ' El trabajo olímpico lleva bastante carga esta semana — carga algo más baja para que hombro y cadera asimilen.' : '';
  const autoregFactor =
    combineAutoregFactors(getAutoregFactor(acwrZone), rpeAutoreg.factor, readiness.factor, responseBias) * rampFactor * reintroFactor * fatigueFactor;
  const rampNote = rampFactor < 1 ? ' Rampa de vuelta activa — carga reducida a propósito mientras coges ritmo de nuevo.' : '';
  const autoregNote = [getAutoregNote(acwrZone, acwrColdStart), rpeAutoreg.note, readiness.note].filter(Boolean).join(' ') || undefined;
  const isOlyGoal = goals.some((g) => g.type === 'mejorar-potencia' || g.type === 'subir-pr');
  const pref = isOlyGoal
    ? goalPreference(goals, (m) => olyMovements.some((o) => o.id === m.id), history, prs)
    : { preferChance: 0, progress: 0, behindSchedule: false };
  // Perfil de respuesta: un levantamiento olimpico del objetivo que progresa despacio gana algo de frecuencia.
  let responseTag = '';
  if (pref.movementId) {
    const mv = getMovementById(pref.movementId);
    const prKey = mv ? (resolveOlyPRKey(mv) ?? resolveVariantPRKey(mv)) : undefined;
    const tier = prKey ? liftTierFor(responseProfile, prKey) : null;
    if (tier === 'lento' || tier === 'regresion') {
      pref.preferChance = Math.min(0.95, pref.preferChance + STALLED_LIFT_FREQ_BONUS);
      responseTag = ' Este levantamiento progresa despacio en tu historial — más frecuencia para desbloquearlo.';
    }
  }

  const lockedMovement = lockedMovementId ? getMovementById(lockedMovementId) : undefined;
  const lockedFamily: OlyFamily | undefined = lockedMovement
    ? lockedMovement.id.includes('snatch')
      ? 'snatch'
      : lockedMovement.id.includes('clean') || lockedMovement.id.includes('jerk')
        ? 'clean'
        : undefined
    : undefined;
  // `avoidedPatterns.has('olyLift')` ya corto la funcion entera al principio si aplica hoy, asi que
  // aqui basta con que el movimiento bloqueado exista y resuelva a una familia real.
  const lockedValid = Boolean(lockedMovement && lockedFamily);

  let family: OlyFamily;
  let movement: Movement;
  let weakPointTag = '';

  if (lockedValid) {
    family = lockedFamily!;
    movement = lockedMovement!;
  } else {
    family = plannedFamily ?? dayPlan.olyFamily;
    // Con plan de semana activo (el caso normal, con macro), la familia de HOY ya viene decidida por
    // `weekPlan.buildMicrocyclePlan` para LA SEMANA ENTERA de una vez — incluida la prioridad de un
    // objetivo de oly urgente, que ya ancla su familia a la mayoria de los dias de oly (ver
    // `anchorFam`/`goalForcedFamily` en weekPlan.ts) sin dejar de alternar. Nada de lo de aqui abajo
    // debe tocar esa decision dia a dia: un sesgo reactivo por dia (aunque sea con baja probabilidad)
    // no tiene forma de saber que decidio el dia anterior/siguiente cuando el atleta esta viendo una
    // semana futura sin entrenar todavia (vista previa desde `WeekStrip`, que ademas CACHEA lo que
    // genera) — eso fue justo lo que paso: cada dia tiraba sus propios dados por separado y a veces
    // salian 3-4 seguidos de la misma familia, y al estar cacheado se quedaba asi para siempre aunque
    // luego el historial real dijera otra cosa. Esta cadena reactiva por dia solo tiene sentido, y solo
    // se usa, cuando NO hay plan de semana (sin macro activo).
    if (!plannedFamily) {
      // Sin plan de semana: se decide la familia dia a dia. Primero un objetivo de oly urgente
      // (intensivo, muy avanzado, o detras de calendario); si no aplica, el mismo orden que en fuerza:
      // una familia con un levantamiento estancado/en caida en el historial real de PRs, si no la peor
      // valorada en `computeWeakPoints`, si no el sesgo de desbalance.
      const goalUrgentFamily = Boolean(
        pref.movementId &&
          pref.goal &&
          actsIntensive(pref.goal, pref.progress, pref.behindSchedule) &&
          (pref.behindSchedule || isEmphasisDay(dayPlan.trainingDayIndex)),
      );
      const stalledFam = stalledOlyFamily(responseProfile);
      const weakFamily = weakestUntrainedOlyFamily(computeWeakPoints(history), history, date);
      if (goalUrgentFamily && rng() < OLY_GOAL_URGENT_BIAS_CHANCE) {
        family = pref.movementId!.includes('snatch') ? 'snatch' : 'clean';
        weakPointTag = ' Tu objetivo de oly pide más frecuencia — hoy priorizamos esta familia.';
      } else if (stalledFam && rng() < WEAK_POINT_BIAS_CHANCE) {
        family = stalledFam;
        weakPointTag = ' Esta familia lleva estancada en tu historial de PRs — más frecuencia para desbloquearla.';
      } else if (weakFamily && rng() < WEAK_POINT_BIAS_CHANCE) {
        family = weakFamily;
        weakPointTag = ' Prioridad extra hoy: esta familia lleva estancada, le damos más frecuencia.';
      } else if (weakPointTag === '' && imbalanceBias.olyFamilies.length > 0 && rng() < IMBALANCE_BIAS_CHANCE) {
        // Sin punto debil de familia que corregir, inclina hacia la familia infra-desarrollada de un
        // par en desbalance (p.ej. snatch bajo respecto al clean). Mismo mecanismo, prioridad menor.
        family = imbalanceBias.olyFamilies[0];
        weakPointTag = ' Prioridad hoy: esta familia va floja respecto a la otra — la equilibramos.';
      }
    }
    // Igual que en fuerza (ver buildStrengthBlock): la alternancia nunca se desactiva. Con plan de
    // semana esto es solo un cinturon extra sobre una decision ya buena; sin plan, es la unica defensa
    // real que queda contra repetir familia dos dias seguidos.
    family = avoidOlyFamilyRepeat(family, history, date);

    // Desbalance `direction: 'high'` (version local, solo para sesgar los candidatos de aqui abajo —
    // se recalcula fuera del if/else para las notas, igual en los dos casos): la variante de potencia
    // de esta familia va demasiado cerca del levantamiento completo -> el limite es recibir abajo.
    const receivingFocusForBias = imbalanceBias.receivingFamilies.includes(family);

    const fullLiftIdsForBias = family === 'snatch' ? ['snatch'] : ['clean-and-jerk', 'clean'];
    // Sin snatch/clean deadlift como levantamiento de trabajo (el atleta prefiere el muscle y los tirones; ver `OLY_PULL_IDS`).
    let candidates = getMovementsByBlock('oly').filter(
      (m) => (family === 'snatch' ? m.id.includes('snatch') : m.id.includes('clean') || m.id.includes('jerk')) && m.id !== 'snatch-deadlift' && m.id !== 'clean-deadlift',
    );

    const isEarlyWeek = week <= 2 && !receivingFocusForBias;
    const biased = isEarlyWeek
      ? candidates.filter((m) => !fullLiftIdsForBias.includes(m.id))
      : candidates.filter((m) => fullLiftIdsForBias.includes(m.id));
    if (biased.length > 0) candidates = biased;

    if (pref.movementId && !candidates.some((c) => c.id === pref.movementId)) {
      const preferredMovement = getMovementById(pref.movementId);
      // El movimiento del objetivo solo entra en su propia familia: con un objetivo de snatch, un día de clean sigue siendo de clean.
      const sameFamily = preferredMovement && (family === 'snatch' ? preferredMovement.id.includes('snatch') : preferredMovement.id.includes('clean') || preferredMovement.id.includes('jerk'));
      if (preferredMovement && sameFamily) candidates = [...candidates, preferredMovement];
    }

    const cleanJerk = forceCleanJerk && family === 'clean' ? getMovementById('clean-and-jerk') : undefined;
    const picked = cleanJerk ?? pickVariedWithPreference(candidates, recentIds, pref.movementId, pref.preferChance);
    if (!picked) return { blocks: [], reasons: [] };
    movement = picked;
    if (cleanJerk) weakPointTag += ' Hoy toca Clean & Jerk completo: una vez a la semana, para no perder el jerk.';
  }

  // Desbalance `direction: 'high'`: la variante de potencia de esta familia va demasiado cerca del
  // levantamiento completo -> el limite es recibir abajo, no el tiron. Hoy se prioriza la version
  // completa (recepcion en sentadilla) y un primer de recepcion, sea cual sea la semana. Se calcula
  // aqui (tras converger family/movement) para que aplique igual con o sin bloqueo de semana.
  const receivingFocus = imbalanceBias.receivingFamilies.includes(family);
  const receivingTag = receivingFocus
    ? ` Tu ${family === 'snatch' ? 'power snatch' : 'power clean'} va muy cerca de tu levantamiento completo — hoy el foco es recibir abajo (${
        family === 'snatch' ? 'snatch balance / overhead squat, recepción profunda' : 'recepción en sentadilla completa'
      }), no la fuerza de tirón.`
    : '';
  const fullLiftIds = family === 'snatch' ? ['snatch'] : ['clean-and-jerk', 'clean'];

  if (isTestDay && fullLiftIds.includes(movement.id)) {
    const testLoadKg = roundToNearestPlate(resolveOlyPR(movement, prs, family, variantPrs));
    const goalTag =
      pref.movementId && movement.id === pref.movementId
        ? pref.behindSchedule
          ? ' Vas por detrás de tu objetivo — le damos más peso hasta que te pongas al día.'
          : ' Prioridad por tu objetivo activo.'
        : '';
    const liftLabel = family === 'snatch' ? 'snatch' : 'clean & jerk';
    const testReasons = collectReasons(weakPointTag, fatigueNote, rampNote, readiness.isLow ? READINESS_TEST_POSTPONE_NOTE : undefined);
    return {
      blocks: [
        {
          block: 'oly',
          movementId: movement.id,
          format: 'Test 1RM',
          reps: '1',
          loadKg: testLoadKg,
          logAsSingle: true,
          notes: `Test de máximo en ${liftLabel} — calienta con aproximaciones técnicas y busca un nuevo máximo a 1 rep. Referencia: ${testLoadKg} kg.${goalTag}${readiness.isLow ? READINESS_TEST_POSTPONE_NOTE : ''}`,
        },
      ],
      reasons: testReasons,
    };
  }

  const scheme = OLY_WEEK_SCHEMES[week];
  // Perfil de respuesta: calibracion de carga de este lift — e1RM medido de series reales si lo hay,
  // si no el feedback cualitativo de la 1ª serie (ver buildStrengthBlock).
  const olyLiftKey = resolveOlyPRKey(movement) ?? resolveVariantPRKey(movement);
  const loadCalibFactor = perLiftLoadFactor(responseProfile, olyLiftKey);
  const calibFactor = loadCalibFactor !== 1 ? loadCalibFactor : setFeelLoadFactor(responseProfile, olyLiftKey);
  // Progresión por resultados (engine/progression.ts): empuje acotado por tus últimas sesiones de este levantamiento.
  const progressionFactor = liftProgressionFactor(responseProfile.progression, olyLiftKey);
  const setFeelFactor = calibFactor * progressionFactor;
  const progressionNoteText = progressionNote(progressionFactor);
  const setFeelNote =
    loadCalibFactor !== 1
      ? ` Ajustado a tu 1RM estimado por las series reales que registraste (${loadCalibFactor > 1 ? 'ibas sobrado, subimos' : 'venías justo, bajamos'}).`
      : calibFactor < 1
        ? ' Tus valoraciones de la primera serie en este levantamiento venían pesadas — ajustamos la carga un pelín a la baja.'
        : calibFactor > 1
          ? ' Tus valoraciones de la primera serie en este levantamiento venían sobradas — subimos la carga un pelín.'
          : '';
  const bwFactor = bodyweightLoadFactor(responseProfile);
  const bwNote = bwFactor < 1 ? ' Vienes perdiendo peso corporal — bajamos un poco la carga hasta que se estabilice.' : '';
  const loadKg = roundToNearestPlate(
    resolveOlyPR(movement, prs, family, variantPrs) * scheme.percent * autoregFactor * setFeelFactor * bwFactor * dose.strengthLoad * (dose.hardLoad ?? 1),
  );
  // Igual que en fuerza: la nota del bloque solo lleva lo de ESTE levantamiento (esquema, objetivo,
  // sensación previa, foco de recepción, rampa/reintro/fatiga). El "por qué hoy" de la sesión
  // (ACWR/RPE/readiness, punto débil, peso corporal, perfil de respuesta) va solo a `coachReasons`.
  const baseNote =
    (pref.movementId && movement.id === pref.movementId
      ? `${scheme.coachNote}${
          pref.behindSchedule ? ' Vas por detrás de tu objetivo — le damos más peso hasta que te pongas al día.' : ' Prioridad por tu objetivo activo.'
        }`
      : scheme.coachNote) +
    setFeelNote +
    progressionNoteText +
    receivingTag +
    reintroNote +
    fatigueNote +
    rampNote;
  const reasons = collectReasons(responseTag, setFeelNote, progressionNoteText, bwNote, weakPointTag, receivingTag, reintroNote, fatigueNote, rampNote, autoregNote);

  // Semana pico: siempre series rectas (consolidar tecnica al maximo esfuerzo). Resto de semanas: variabilidad de formato.
  // EMOM es un estilo del levantamiento principal, no reemplaza el complejo de 2 movimientos (primer + principal).
  const canUseEmom = week !== 3;
  const useEmom = canUseEmom && rng() < 0.3;

  const straightEntry: SessionBlockResult = {
    block: 'oly',
    movementId: movement.id,
    sets: scheme.sets + extraSets,
    reps: String(scheme.reps),
    loadKg,
    notes: baseNote,
    ...(scheme.reps >= 2 ? { repStyle: 'touch-and-go' as const } : {}),
  };
  // "10 singles de calidad" (patrón Mayhem): EMOM largo de una repetición a peso constante — mucho
  // volumen técnico a intensidad media-alta sin acercarse al fallo.
  const tenSinglesEntry: SessionBlockResult = {
    block: 'oly',
    movementId: movement.id,
    sets: 10,
    reps: '1',
    loadKg,
    notes: `${baseNote} 10 singles de calidad: 1 repetición cada 60-75 s a un peso constante que puedas clavar las 10 veces (${loadKg} kg) — técnica idéntica en todas.`,
  };
  const heavySingleEntry: SessionBlockResult = {
    block: 'oly',
    movementId: movement.id,
    reps: '1',
    loadKg,
    logAsSingle: true,
    notes: `${baseNote} Sube a un single pesado del día: aproxima en 5-7 series y busca el más pesado que salga técnicamente limpio, sin forzar un fallo. Referencia: ${loadKg} kg.`,
  };

  let mainEntry: SessionBlockResult;
  if (useEmom) {
    const emomMinutes = [8, 10, 12][Math.floor(rng() * 3)];
    mainEntry = {
      block: 'oly',
      movementId: movement.id,
      // La duración va en `format` (chip visible en la tarjeta); las reps quedan limpias en "1 rep/min".
      format: `EMOM ${emomMinutes} min`,
      reps: '1 rep/min',
      loadKg,
      logAsSingle: true,
      notes: `${baseNote} Formato EMOM ${emomMinutes} min: una repetición técnica cada minuto.`,
    };
  } else if (week === 3) {
    // Semana pico: variantes Mayhem — subir a un single del día, o 10 singles de calidad; si no, series rectas.
    const r = rng();
    mainEntry = r < 0.35 ? heavySingleEntry : r < 0.6 ? tenSinglesEntry : straightEntry;
  } else if (week === 2 && rng() < 0.22) {
    mainEntry = tenSinglesEntry;
  } else {
    mainEntry = straightEntry;
  }

  // De vez en cuando, el levantamiento principal va en olas (ver `olyWaves.ts`): 2-3 mini-rampas seguidas, cada una más alta que la
  // anterior, y la última serie es la carga fuerte del día. Sorteo propio (fecha + familia) que se gasta siempre igual: decidir esto
  // no mueve ningún otro sorteo, y los de arriba (EMOM, singles) se hacen igual aunque luego las olas los releven.
  const waveTemplate = pickOlyWaveTemplate(week, seededRng(`oly-waves|${toLocalIsoDate(date)}|${family}`));
  const waveDay = Boolean(waveTemplate) && allowWaves && !receivingFocus;
  if (waveDay && waveTemplate) {
    const topKg = roundToNearestPlate((loadKg * waveTemplate.topPct) / scheme.percent);
    const { setPlan, waveSize, stepKg } = buildOlyWavePlan(topKg, waveTemplate);
    mainEntry = {
      block: 'oly',
      movementId: movement.id,
      format: `Olas · ${waveTemplate.waves} × ${waveTemplate.pattern}`,
      sets: setPlan.length,
      reps: waveTemplate.pattern,
      loadKg: topKg,
      setPlan,
      waveSize,
      notes:
        `${baseNote} ${waveTemplate.waves} olas de ${waveTemplate.pattern}: en cada ola las repeticiones bajan y el peso sube, y la siguiente arranca ${stepKg} kg por encima. ` +
        `La última serie (${topKg} kg) es la carga fuerte del día; descansa 2-3 min entre series y algo más entre olas.`,
      ...(Math.max(...waveTemplate.reps) >= 2 ? { repStyle: 'touch-and-go' as const } : {}),
    };
  }

  // Complejo (el primer día de cada familia de la semana, ver `weekPlan.olyComplex`): sustituye al levantamiento principal. Sorteo propio
  // (fecha + familia) para no mover ningún otro; el resto del bloque —primer técnico, calentamiento y tirón— se mantiene.
  let complexEntry: SessionBlockResult | null = null;
  if (complexPool && !isTestDay) {
    // Con un aviso de molestia (rodilla, hombro…) fuera los complejos con algún paso que cargue esa zona (sentadillas, saltos…).
    const safePool: ComplexPool = {
      ...complexPool,
      all: complexPool.all.filter((x) =>
        x.steps.every((s) => {
          const m = getMovementById(s.movementId);
          return !m || !avoidsMovement(avoidedPatterns, m);
        }),
      ),
    };
    const draw = seededRng(`oly-complex|${toLocalIsoDate(date)}|${family}`);
    const hiddenIds = new Set(complexPool.hidden);
    // Un bloqueo solo vale si el complejo es de la familia del día: un complejo mixto (snatch + clean sin soltar la barra) no se puede hacer.
    const forced = lockedComplexId ? safePool.all.find((x) => x.id === lockedComplexId && x.family === family && !hiddenIds.has(x.id)) : undefined;
    const picked =
      forced ??
      pickComplex({
        family,
        week,
        pool: safePool,
        recentMovementIds: recentIds,
        receivingFocus,
        draw,
      });
    if (picked) {
      complexEntry = buildComplexBlock({
        complex: picked,
        week,
        prs,
        variantPrs,
        dayFactor: autoregFactor * dose.strengthLoad * (dose.hardLoad ?? 1),
        sets: extraSets > 0 ? COMPLEX_WEEK_SETS[week] + extraSets : undefined,
        notes: `${scheme.coachNote} ${complexNote(picked, (id) => getMovementById(id)?.name ?? id)}${receivingTag}${reintroNote}${fatigueNote}${rampNote}`,
      });
      if (complexEntry) {
        mainEntry = complexEntry;
        reasons.push(`Hoy toca un complejo de ${family === 'snatch' ? 'snatch' : 'clean'} (${picked.name}).`);
      }
    }
  }
  const complexStepIds = new Set(complexEntry?.complex?.steps.map((s) => s.movementId) ?? []);

  // Tracción por encima del levantamiento, DESPUÉS del trabajo principal (patrón Mayhem/haltero):
  // tirón alto o deadlift del lift a un % igual o superior al del levantamiento. No en descarga ni
  // en días de foco de recepción. `excludeId` es el primer del complejo, para no repetir movimiento.
  const pullPercent = receivingFocus ? 0 : OLY_PULL_PERCENT[week];
  const buildPullTail = (excludeId?: string): SessionBlockResult[] => {
    if (pullPercent <= 0) return [];
    const pullPool = OLY_PULL_IDS[family]
      .map((id) => getMovementById(id))
      .filter((m): m is Movement => m !== undefined && m.id !== movement.id && m.id !== excludeId && !complexStepIds.has(m.id));
    const pullMovement = pickVaried(pullPool, recentIds);
    if (!pullMovement) return [];
    const pullLoadKg = roundToNearestPlate(
      resolveOlyPR(pullMovement, prs, family, variantPrs) * pullPercent * autoregFactor,
    );
    return [
      {
        block: 'oly',
        movementId: pullMovement.id,
        sets: 3,
        reps: '3',
        loadKg: pullLoadKg,
        notes: `Tracción por encima del levantamiento a ${Math.round(pullPercent * 100)}% de tu ${
          family === 'snatch' ? 'snatch' : 'clean'
        } — extensión completa y timing de la tirada, sin tirar hacia abajo bajo la barra.${autoregNote ? ` ${autoregNote}` : ''}`,
      },
    ];
  };

  // Día combinado (último de oly de la semana, estilo Day 5 de Mayhem): tras el trabajo de la familia
  // principal, cierra con un toque ligero de la otra. No en descarga (semana 4) ni en día de foco de
  // recepción — esos días ya tienen un objetivo concreto.
  const buildCombinedTail = (): SessionBlockResult[] => {
    if (!combined || week === 4 || receivingFocus) return [];
    const otherFamily: OlyFamily = family === 'snatch' ? 'clean' : 'snatch';
    const otherId = otherFamily === 'snatch' ? 'snatch' : 'clean-and-jerk';
    const otherMovement = getMovementById(otherId);
    if (!otherMovement) return [];
    const otherLoadKg = roundToNearestPlate(resolveOlyPR(otherMovement, prs, otherFamily, variantPrs) * 0.72 * autoregFactor);
    return [
      {
        block: 'oly',
        movementId: otherId,
        sets: 3,
        reps: '1',
        loadKg: otherLoadKg,
        notes: `${COMBINED_TAIL_PREFIX} (estilo Day 5 de Mayhem): cierra con 3 singles técnicos de ${
          otherFamily === 'snatch' ? 'snatch' : 'clean & jerk'
        } al ~72% (${otherLoadKg} kg) — velocidad y posición, sin buscar máximos.`,
      },
    ];
  };

  // Calentamiento especifico de barra, al inicio del bloque de Oly (que se hace despues del WOD, ya
  // en caliente): Burgener con PVC segun la familia -> complejo de barra vacia -> rampa de carga en
  // 3-4 series hasta el primer peso de trabajo. Nada de movilidad/articular aqui: eso ya se hizo
  // arriba. Ver `buildWarmupBlock` para el reparto por fases.
  const workingKg = complexEntry?.loadKg ?? loadKg;
  const barbellPrimer: SessionBlockResult[] = [
    {
      block: 'oly',
      movementId: family === 'snatch' ? 'burgener-warmup-snatch' : 'burgener-warmup-clean',
      subgroup: 'Calentamiento de barra',
      reps: 'PVC · 3-5 reps/posición',
      notes: `Ya vienes en caliente del WOD — aquí solo barra, sin movilidad. Burgener con PVC y complejo de barra vacía, y luego sube en 3-4 series hasta tu primer peso de trabajo (${workingKg} kg). Prioriza posiciones y velocidad de codos, no la carga.`,
    },
    { block: 'oly', movementId: 'barbell-warmup-complex', subgroup: 'Calentamiento de barra', reps: '2-3 rondas' },
    { block: 'oly', movementId: 'movement-specific-primer', subgroup: 'Calentamiento de barra', reps: '3-4 series ascendentes', loadKg: workingKg },
  ];

  // Complejo real de oly: un primer tecnico (hang, muscle, pull, balance...) antes del levantamiento
  // principal, no un movimiento aislado — asi se entrena de verdad en programacion profesional.
  const familyPool = getMovementsByBlock('oly').filter((m) =>
    family === 'snatch' ? m.id.includes('snatch') : m.id.includes('clean') || m.id.includes('jerk'),
  );
  // El primer es trabajo de posición/tirón/técnica DEL levantamiento (snatch o clean), nunca un drill
  // de jerk suelto — un "tall jerk" o "jerk balance" antes de un complejo de snatch/clean no pega y
  // ademas saturaba el pool de la familia clean (todos los dias salia el mismo).
  const primerCandidates = familyPool.filter(
    (m) => m.id !== movement.id && !complexStepIds.has(m.id) && m.progressionOf && !/jerk/.test(m.id),
  );
  // Con foco de recepcion, el primer se elige entre drills de recibir abajo (solo el snatch tiene
  // versiones de recepcion puras en el catalogo; el clean se apoya solo en el sesgo de arriba).
  const receivingPrimers = receivingFocus
    ? primerCandidates.filter((m) => RECEIVING_PRIMER_IDS[family].includes(m.id))
    : [];
  // Sesgo por semana de meso: técnica ancha -> power -> completo -> descarga (ver OLY_PRIMER_WEEK_BIAS).
  const musclePrimers = primerCandidates.filter((m) => /^muscle-/.test(m.id));
  // El sorteo del muscle usa su propio generador (fecha + familia), no el rng general del día: así no desplaza el resto de
  // sorteos (familia, tirones, WOD…) y el reparto de la semana sigue igual salvo el primer del complejo.
  const muscleFirst = musclePrimers.length > 0 && seededRng(`oly-muscle|${toLocalIsoDate(date)}|${family}`)() < OLY_PRIMER_MUSCLE_CHANCE[week];
  const weekPrimers = muscleFirst ? musclePrimers : primerCandidates.filter((m) => OLY_PRIMER_WEEK_BIAS[week].test(m.id));
  const primerPool =
    receivingPrimers.length > 0 ? receivingPrimers : weekPrimers.length > 0 ? weekPrimers : primerCandidates;
  const primerMovement = pickVaried(primerPool, recentIds);
  if (!primerMovement) return { blocks: [...barbellPrimer, mainEntry, ...buildPullTail(), ...buildCombinedTail()], reasons };

  const primerLoadKg = roundToNearestPlate(
    resolveOlyPR(primerMovement, prs, family, variantPrs) * scheme.percent * primerLoadFactor(primerMovement.id) * autoregFactor,
  );
  const primerEntry: SessionBlockResult = {
    block: 'oly',
    movementId: primerMovement.id,
    // En un día de olas o de complejo el primer técnico se queda en 3 series: el volumen del día lo pone lo principal.
    sets: waveDay || complexEntry ? Math.min(3, scheme.sets) : scheme.sets,
    reps: OLY_PRIMER_REPS,
    notes: `Primer técnico antes del levantamiento principal — prioriza posición, no peso.${
      receivingPrimers.length > 0 ? ' Hoy es un drill de recepción: recibe lo más abajo posible.' : OLY_PRIMER_PHASE_NOTE[week]
    }${autoregNote ? ` ${autoregNote}` : ''}`,
    loadKg: primerLoadKg,
  };

  return { blocks: [...barbellPrimer, primerEntry, mainEntry, ...buildPullTail(primerMovement.id), ...buildCombinedTail()], reasons };
}

/**
 * Cada cuantos dias de benchmark se fuerza un retest deliberado de un benchmark real ya hecho
 * (~5-6 semanas a 1 benchmark/semana). Se mide en dias transcurridos desde el ultimo intento
 * conocido (no un contador acumulado) porque el historial es una ventana rodante de HISTORY_LIMIT
 * sesiones: un contador absoluto se desincroniza en cuanto empiezan a expirar entradas antiguas.
 */
const RETEST_INTERVAL = 6;
/** Cuantos de los ultimos WODs generados (con formato registrado) se excluyen del sorteo de formato. */
const WOD_FORMAT_MEMORY = 2;

const WOD_LEAD_LABEL: Record<WodDomain, string> = {
  weighted: 'hoy manda la barra (el WOD carga peso; otro día de la semana mandan los gimnásticos y otro el cardio)',
  gymnastics: 'hoy mandan los gimnásticos (el WOD trabaja control corporal; otro día manda la barra y otro el cardio)',
  monostructural: 'hoy manda el cardio (el WOD es de motor; otro día manda la barra y otro los gimnásticos)',
};

function formatIsoDateShort(iso: string): string {
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`));
}

function countBenchmarkDaySessions(history: SessionHistoryEntry[]): number {
  return history.filter((entry) => entry.movementIds.some((id) => id.startsWith('benchmark:'))).length;
}

/** Dias de benchmark ocurridos estrictamente despues de una fecha dada, dentro del historial visible. */
function benchmarkDaysSince(history: SessionHistoryEntry[], sinceDateIso: string): number {
  return history.filter(
    (entry) => entry.date > sinceDateIso && entry.movementIds.some((id) => id.startsWith('benchmark:')),
  ).length;
}

/** Domino predominante del ultimo benchmark completado, para que el siguiente no repita el mismo estimulo. */
function getLastBenchmarkDomain(history: SessionHistoryEntry[]): ReturnType<typeof dominantWodDomain> | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const benchmarkId = history[i].movementIds.find((id) => id.startsWith('benchmark:'))?.replace('benchmark:', '');
    if (!benchmarkId) continue;
    const wod = benchmarkWorkouts.find((w) => w.id === benchmarkId);
    if (wod) return dominantWodDomain(wod.movements);
  }
  return null;
}

/**
 * Busca el benchmark real (girl/hero/open, no custom) cuyo ultimo intento registrado sea el mas
 * antiguo — el mas "atrasado" para un retest. Un coach de verdad no reintroduce piezas custom sin
 * identidad propia para medir progreso, solo los benchmarks reconocibles.
 */
function findRetestCandidate(
  history: SessionHistoryEntry[],
): { wod: BenchmarkWorkout; prevDate: string; prevResult: WodResult } | null {
  const lastAttempt = new Map<string, { date: string; result: WodResult }>();
  for (const entry of history) {
    if (!entry.wodResult) continue;
    const benchmarkId = entry.movementIds.find((id) => id.startsWith('benchmark:'))?.replace('benchmark:', '');
    if (!benchmarkId) continue;
    const wod = benchmarkWorkouts.find((w) => w.id === benchmarkId);
    // Un benchmark con un movimiento excluido (pistol) o en equipo no se vuelve a servir, así que tampoco cuenta como retest pendiente.
    if (!wod || wod.category === 'custom' || usesExcludedMovement(wod.movements, wod.format) || isTeamWod(wod.format)) continue;
    lastAttempt.set(benchmarkId, { date: entry.date, result: entry.wodResult });
  }
  if (lastAttempt.size === 0) return null;

  const [oldestId, info] = [...lastAttempt.entries()].sort((a, b) => a[1].date.localeCompare(b[1].date))[0];
  const wod = benchmarkWorkouts.find((w) => w.id === oldestId)!;
  return { wod, prevDate: info.date, prevResult: info.result };
}

/** La marca anterior de un retest tal como se cuenta en las notas: un CAP (no terminado) no es un tiempo. */
function retestPrevText(prev: WodResult): string {
  return prev.capped ? `sin terminar (${prev.value})` : prev.value;
}

/** El objetivo del retest. Tras un CAP no hay un tiempo del que "bajar": primero hay que terminarlo dentro del cap. */
function retestChaseNote(scoreType: WodResult['scoreType'], prev: WodResult): string {
  if (prev.capped) return 'Objetivo: terminarlo dentro del time cap.';
  return scoreType === 'time'
    ? `Objetivo: bajar de ${prev.value} — un 2-4% menos ya es un buen salto.`
    : `Objetivo: superar ${prev.value} — apunta a +2-4 reps.`;
}

export interface RetestHeadsUp {
  name: string;
  /** Marca anterior formateada (ej. "4:32", "8+12"). */
  prevValue: string;
  /** Fecha ISO del intento anterior. */
  prevDate: string;
  /** true si la puntuacion es tiempo (bajar es mejorar). */
  lowerIsBetter: boolean;
}

/**
 * Aviso anticipado de retest: el motor ya decide "hoy toca retest de X" el propio dia (dentro de
 * `buildWodBlock`), pero el atleta se entera sin margen para prepararse. Esto mira si el benchmark
 * real mas atrasado esta a punto de tocar (this o el proximo dia de benchmark) para poder avisar
 * antes. No cambia nada del motor — es una lectura pura para un banner en Planificacion.
 */
export function peekRetestHeadsUp(
  history: SessionHistoryEntry[],
  today: Date,
  trainingDaysPerWeek: 3 | 4 | 5 | 6,
): RetestHeadsUp | null {
  const candidate = findRetestCandidate(history);
  if (!candidate) return null;

  // Se avisa cuando ya toca o falta un solo dia de benchmark para que toque.
  const since = benchmarkDaysSince(history, candidate.prevDate);
  if (since < RETEST_INTERVAL - 1) return null;

  // El dia-de ya lo cubre la nota del bloque WOD (lunes / dia de benchmark). Aqui solo interesa
  // el aviso previo, en un dia que no sea el propio dia de benchmark.
  if (getDayPlan(getWeekdayIndex(today), trainingDaysPerWeek).trainingDayIndex === 0) return null;

  return {
    name: candidate.wod.name,
    prevValue: candidate.prevResult.value,
    prevDate: candidate.prevDate,
    lowerIsBetter: candidate.wod.scoreType === 'time',
  };
}

/**
 * Escalera (ascendente o descendente) con un "peaje" de monoestructural fijo entre cada escalon —
 * cada escalon y cada peaje son su propia entrada en el bloque, en el orden real en que se hacen
 * (main, peaje, main, peaje...). No hace falta ningun campo nuevo en SessionBlockResult: la tarjeta
 * ya numera las entradas del WOD en orden, asi que una secuencia intercalada se representa tal cual
 * es, sin inventar una sub-estructura de "pasos" separada.
 */
function buildLadderFillerEntries(
  main: Movement,
  filler: Movement,
  steps: number[],
  loadKg: number | undefined,
  format: string,
  title: string,
  notes: string,
  wodTarget?: SessionBlockResult['wodTarget'],
): SessionBlockResult[] {
  const entries: SessionBlockResult[] = [];
  for (const reps of steps) {
    entries.push({ block: 'wod', movementId: main.id, reps: String(reps), loadKg, format, title, notes, wodTarget });
    entries.push({ block: 'wod', movementId: filler.id, reps: WOD_PRESCRIPTION[filler.id] ?? '10 cal', format, title, notes, wodTarget });
  }
  return entries;
}

/**
 * Intervalo hasta el fallo donde el peso sube cada ronda en vez de las reps — un movimiento de
 * barra/olimpico a reps fijas subiendo de carga, emparejado con un movimiento gimnastico a reps
 * fijas que no cambia. Solo tiene sentido para un levantamiento con PR real (WOD_BARBELL_LOAD_PERCENT),
 * por eso este formato nunca se ofrece en mantenimiento (ver buildMaintenanceWodBlock).
 */
function buildRisingLoadIntervalEntries(
  barbell: Movement,
  fixed: Movement,
  basePercent: number,
  pr: number,
  format: string,
  title: string,
  notes: string,
): SessionBlockResult[] {
  const entries: SessionBlockResult[] = [];
  for (let step = 0; step < RISING_LOAD_INTERVAL_STEPS; step++) {
    const percent = basePercent + RISING_LOAD_INTERVAL_INCREMENT_PERCENT * step;
    const loadKg = roundToNearestPlate(pr * percent);
    entries.push({ block: 'wod', movementId: barbell.id, reps: WOD_PRESCRIPTION[barbell.id] ?? '5-8', loadKg, format, title, notes });
    entries.push({ block: 'wod', movementId: fixed.id, reps: WOD_PRESCRIPTION[fixed.id] ?? '8-12', format, title, notes });
  }
  return entries;
}

/**
 * Triada de barra + peaje de monoestructural entre cada movimiento (ej. Deadlift/Power Clean/Push
 * Jerk con dobles entre cada uno) — mismo principio que `buildLadderFillerEntries` pero con 3
 * movimientos principales a reps fijas en vez de una escalera. El numero de rondas se comunica en
 * `format` (igual que ya hace el resto de formatos con `timeDomain.rounds`), no se repiten las 6
 * entradas por cada ronda real.
 */
function buildBarbellComplexEntries(
  mains: Movement[],
  filler: Movement,
  prs: PersonalRecords,
  bodyweightKg: number | null,
  format: string,
  title: string,
  notes: string,
  wodTarget?: SessionBlockResult['wodTarget'],
  loadFactor = 1,
): SessionBlockResult[] {
  const entries: SessionBlockResult[] = [];
  for (const m of mains) {
    const loadKg = wodMovementLoadKg(m, prs, bodyweightKg, loadFactor);
    entries.push({ block: 'wod', movementId: m.id, reps: WOD_PRESCRIPTION[m.id] ?? '8-10', loadKg, format, title, notes, wodTarget });
    entries.push({ block: 'wod', movementId: filler.id, reps: WOD_PRESCRIPTION[filler.id] ?? '20-25', format, title, notes, wodTarget });
  }
  return entries;
}

/**
 * Cada dia de entreno lleva WOD; lo que cambia con el enfasis del dia es cuanto: en un dia de
 * fuerza el metcon es corto y de bajo impacto (el presupuesto de recuperacion va a la barra), en un
 * dia de metcon es mas largo, y en un dia mixto es el de siempre. Factor sobre rondas/minutos, ADEMAS
 * del `energy.durationScale` de la fase.
 */
const EMPHASIS_WOD_SCALE: Record<'mixto' | 'fuerza' | 'metcon', number> = {
  fuerza: 0.6,
  mixto: 1,
  metcon: 1.15,
};

/**
 * Dosis del dia: la progresion DENTRO del mesociclo (ver `resolveWeekProgression`) por la onda de
 * intensidad dura/media/suave de la semana (ver `planDayIntensity`), ya combinadas y acotadas. Se
 * calcula una vez en `generateDailySession` y se pasa a los bloques.
 */
interface DayDose {
  /** Multiplicador sobre rondas/minutos del WOD. */
  wodVolume: number;
  /** Multiplicador sobre el numero de series de fuerza y accesorio. */
  strengthSets: number;
  /** Multiplicador (pequeño) sobre la carga de fuerza. */
  strengthLoad: number;
  /** Más carga que ha pedido el atleta (dureza en modo intensidad, ver `engine/hardness.ts`): 1 o ausente = sin cambio. Solo fuerza y oly. */
  hardLoad?: number;
  /** Intensidad relativa del dia, para las notas. */
  dayIntensity: DayIntensity;
}

/** Factores de la onda de intensidad del dia — un dia 'alta' empuja un pelin, un 'baja' recorta volumen (y algo de carga). */
const INTENSITY_VOL: Record<DayIntensity, number> = { alta: 1.05, media: 1, baja: 0.9 };
const INTENSITY_LOAD: Record<DayIntensity, number> = { alta: 1, media: 1, baja: 0.97 };

const clampDose = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Peso corporal más reciente del atleta en kg, o null si no hay ningún pesaje registrado. */
function latestBodyweightKg(log: BodyweightEntry[] | undefined): number | null {
  if (!log || log.length === 0) return null;
  const sorted = [...log].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  return latest && latest.kg > 0 ? latest.kg : null;
}

/** Redondea una carga (kg) al tamaño de kettlebell real más cercano. */
function roundKettlebell(kg: number): number {
  return KETTLEBELL_SIZES_KG.reduce((best, size) => (Math.abs(size - kg) < Math.abs(best - kg) ? size : best));
}

/**
 * Carga (kg) de un movimiento de WOD: primero el % de PR (`WOD_BARBELL_LOAD_PERCENT`, más preciso);
 * si el movimiento no tiene PR propio, una fracción del peso corporal (`WOD_RX_BW_FRACTION`) cuando
 * hay un pesaje registrado. `undefined` si no aplica ninguna (bodyweight/funcional, o sin peso corporal).
 */
function wodMovementLoadKg(
  m: Movement,
  prs: PersonalRecords,
  bodyweightKg: number | null,
  /** Factor de autorregulacion del dia (ver `getWodLoadFactor`); 1 = Rx sin recorte. */
  loadFactor = 1,
): number | undefined {
  const pct = WOD_BARBELL_LOAD_PERCENT[m.id];
  if (pct) {
    const prKey = resolveStrengthPRKey(m) ?? resolveOlyPRKey(m);
    if (prKey) return roundToNearestPlate(prs[prKey] * pct * loadFactor);
  }
  const bw = WOD_RX_BW_FRACTION[m.id];
  if (bw && bodyweightKg && bodyweightKg > 0) {
    const raw = bodyweightKg * bw.fraction * loadFactor;
    return bw.round === 'kb' ? roundKettlebell(raw) : roundToNearestPlate(raw);
  }
  return undefined;
}

/**
 * Grupos de patrones que compiten por los mismos musculos/agarre: tiron (vertical + horizontal),
 * empuje (horizontal + vertical), pierna (sentadilla, zancada, salto) y bisagra.
 */
const INTERFERENCE_GROUPS: MovementPattern[][] = [
  ['verticalPull', 'horizontalPull'],
  ['horizontalPush', 'verticalPush'],
  ['squat', 'lunge', 'jump', 'impact'],
  ['hinge'],
];

/**
 * `true` si el movimiento se prescribe en repeticiones. Los que van en metros o calorias (remo, carrera,
 * bici, acarreos, lanzadera) o "por lado" no valen como movimiento principal de una escalera de reps:
 * "21-15-9 suitcase carries" no significa nada. Ver `WOD_PRESCRIPTION`.
 */
function isRepBasedMovement(m: Movement): boolean {
  return !/\d\s*(m\b|cal\b)|por lado/i.test(WOD_PRESCRIPTION[m.id] ?? '');
}

/** El pool solo con movimientos en reps si queda alguno; si no, el pool entero (mejor eso que no poder armar el WOD). */
export function preferRepBased(pool: Movement[]): Movement[] {
  const reps = pool.filter(isRepBasedMovement);
  return reps.length > 0 ? reps : pool;
}

/** Patrones (grupos enteros) que los movimientos de un bloque ya cargan hoy — para que otro bloque los esquive. */
function interferingPatterns(blocks: SessionBlockResult[]): Set<MovementPattern> {
  const out = new Set<MovementPattern>();
  for (const b of blocks) {
    const pattern = getMovementById(b.movementId)?.pattern;
    const group = pattern ? INTERFERENCE_GROUPS.find((g) => g.includes(pattern)) : undefined;
    group?.forEach((p) => out.add(p));
  }
  return out;
}

/**
 * Interruptor del WOD real del catálogo (encendido): apagado, el WOD sale siempre del generador, como antes. Existe para
 * poder probar el generador (último recurso) por separado; la app no lo apaga.
 */
let realWodSelection = true;
export function isRealWodSelectionEnabled(): boolean {
  return realWodSelection;
}
export function setRealWodSelectionEnabled(enabled: boolean): void {
  realWodSelection = enabled;
}

/** Movimientos reales de un WOD del catálogo (para el análisis de dominios del historial). */
function realWodMovementIds(catalogId: string): string[] | undefined {
  return getCatalogWod(catalogId)?.movementIds;
}

/** Un movimiento del WOD de una sesión, para preguntar qué se escaló al cerrarla. */
export interface SessionWodMovement {
  movementId: string;
  /** Parte del WOD (1, o 2 en un doble WOD). */
  part: 1 | 2;
  /** Carga Rx prescrita, si el bloque la trae (los WODs reales de tarjeta no la traen). */
  rxKg?: number;
}

/** El peso Rx del thruster de Fran (hombres). */
const FRAN_THRUSTER_KG = 43;

/** Los movimientos del WOD de una sesión (sin repetir), con su parte y, si se conoce, su carga Rx. */
export function wodMovementsOfSession(session: DailySession): SessionWodMovement[] {
  const out: SessionWodMovement[] = [];
  const seen = new Set<string>();
  for (const b of session.blocks.filter((x) => x.block === 'wod')) {
    const part = (b.wodPart === 2 ? 2 : 1) as 1 | 2;
    let ids: string[];
    if (b.wodCatalogId) ids = realWodMovementIds(b.wodCatalogId) ?? [b.movementId];
    else if (b.movementId.startsWith('benchmark:')) ids = benchmarkWorkouts.find((w) => w.id === b.movementId.slice('benchmark:'.length))?.movements ?? [];
    else ids = [b.movementId];
    for (const id of ids) {
      if (!getMovementById(id) || seen.has(`${part}|${id}`)) continue;
      seen.add(`${part}|${id}`);
      const known = b.movementId === 'benchmark:fran' && id === 'thruster' ? FRAN_THRUSTER_KG : !b.wodCatalogId ? b.loadKg : undefined;
      out.push({ movementId: id, part, ...(known ? { rxKg: known } : {}) });
    }
  }
  return out;
}

/**
 * WOD REAL de una programación (PushJerk, Mayhem, CompTrain, Invictus, clásicos) elegido para hoy en vez de uno
 * generado: puntúa el catálogo por la duración que pide el día, el sistema energético y el dominio planificados, la
 * exigencia frente a cómo llegas y la interferencia con la fuerza y el accesorio de hoy (ver `wodSelection.ts`).
 * Devuelve null si no queda ninguno compatible (molestias, repetidos): entonces decide el generador, como último recurso.
 * Los de PushJerk se sirven estructurados, con las cargas del coach; los demás, como tarjeta con su formato original.
 */
function pickRealWod(a: {
  ctx: Omit<SelectionContext, 'recentCatalogIds' | 'lastSource' | 'recentFormats'>;
  history: SessionHistoryEntry[];
  recentBenchmarkIds: Set<string>;
  prs: PersonalRecords;
  bodyweightKg: number | null;
  loadFactor: number;
  effortNote: string;
  /** Pista de ritmo del sistema energético de hoy (va a la nota). */
  paceCue: string;
  /** Día de doble WOD: la parte que se sirve (cada bloque lleva `wodPart` y la nota abre con "Parte N de 2"). */
  part?: 1 | 2;
  /** Ids de catálogo ya elegidos hoy (la otra parte de un doble WOD): no se repiten. */
  alsoRecentIds?: string[];
}): { blocks: SessionBlockResult[]; reasons: string[]; wod: CatalogWod } | null {
  const served = pickRealWodUnparted(a);
  if (!served || !a.part) return served;
  const prefix =
    a.part === 1
      ? 'Parte 1 de 2 — pieza corta e intensa; luego 5-10 min de descanso antes de la parte 2. '
      : 'Parte 2 de 2 — tras 5-10 min de descanso; complementa a la parte 1. ';
  return {
    ...served,
    blocks: served.blocks.map((b) => ({ ...b, wodPart: a.part, wodKind: 'library', notes: `${prefix}${b.notes ?? ''}`.trim() })),
  };
}

function pickRealWodUnparted(a: Parameters<typeof pickRealWod>[0]): { blocks: SessionBlockResult[]; reasons: string[]; wod: CatalogWod } | null {
  const recentCatalogIds = new Set<string>(a.alsoRecentIds ?? []);
  const recentSeq: CatalogWod[] = [];
  for (const e of recentRealWodHistory(a.history)) {
    // Un día de doble WOD guarda los dos WODs en `wodCatalogIds`; el resto, un solo id.
    const ids = e.wodCatalogIds ?? [e.wodCatalogId ?? (e.wodLibraryId ? `lib:${e.wodLibraryId}` : undefined)];
    for (const id of ids) {
      if (!id) continue;
      recentCatalogIds.add(id);
      const w = getCatalogWod(id);
      if (w) recentSeq.push(w);
    }
  }
  for (const id of a.recentBenchmarkIds) recentCatalogIds.add(`bm:${id}`);
  // La categoría que falta en «Tu nivel» solo empuja en un día normal (no en pico o taper de competición, ni llegando justo, ni de recuperación, ni en la parte 2 de un doble WOD).
  const need = wantedWodNeed;
  const nudge = need !== null && !a.ctx.competitionPeak && a.ctx.lightPref < 0.4 && a.ctx.energy !== 'recuperacion' && !a.ctx.complement;
  const ctx: SelectionContext = {
    ...a.ctx,
    recentCatalogIds,
    lastSource: recentSeq[0]?.source,
    recentFormats: recentSeq.map((w) => w.format),
    recentSources: recentSeq.map((w) => w.source),
    ...(nudge
      ? {
          wanted: {
            category: need.category,
            categoryLabel: WOD_CATEGORY_LABEL[need.category],
            ...(need.repeatCatalogId ? { repeatCatalogId: need.repeatCatalogId } : {}),
            reason: need.reason,
            categoryOf: (w: CatalogWod) => categoryOfCatalogWod(w, a.prs),
          },
        }
      : {}),
  };
  const ranked = rankCatalogWods(getWodCatalog(), ctx);
  // El WOD "de siempre" del dia sale de un sorteo con semilla propia (macro + fecha + parte), no del flujo del dia; cada
  // regeneracion ("Otro WOD") pasa al siguiente mejor de la lista, sin repetir hasta dar la vuelta.
  const sequence = rankedSequence(ranked, seededRng(`wod-pick:${wodSeedKey}:${a.part ?? 0}`));
  const pick = sequence.length > 0 ? sequence[wodVariant % sequence.length] : null;
  if (!pick) return null;
  const served = serveRealWod(pick, ctx, a);
  // Se recuerda la elección de un día de un solo WOD: después de generar toda la sesión se puede ver si otro candidato encaja mejor con el esfuerzo de hoy.
  if (served && !a.part) lastRealPick = { a, ctx, ranked, served };
  return served;
}

type RealWodArgs = Parameters<typeof pickRealWod>[0];

/** La última elección de WOD real del día que se está generando (un día de un solo WOD), con lo necesario para servir otro candidato. */
let lastRealPick: { a: RealWodArgs; ctx: SelectionContext; ranked: RankedWod[]; served: { blocks: SessionBlockResult[]; reasons: string[]; wod: CatalogWod } } | null = null;

/** Los bloques y las razones de servir `pick` como WOD del día (PushJerk estructurado con las cargas del coach; el resto, como tarjeta con su formato). */
function serveRealWod(pick: RankedWod, ctx: SelectionContext, a: RealWodArgs): { blocks: SessionBlockResult[]; reasons: string[]; wod: CatalogWod } | null {
  const wod = pick.wod;
  const reasons = [`Hoy toca un WOD real de la programación de ${SOURCE_LABEL[wod.source]} (${wod.name}), no uno generado.`, ...explainChoice(pick, ctx)];
  if (a.loadFactor < 0.99) reasons.push(`Las cargas van recortadas un ${Math.round((1 - a.loadFactor) * 100)} % por cómo llegas hoy.`);
  const notes = `${reasons[0]}${a.effortNote} Ritmo: ${a.paceCue}.`;
  const blocks = catalogWodBlocks(wod, reasons[0], { ...a, notes });
  return blocks ? { blocks, reasons, wod } : null;
}

/** Los bloques de un WOD del catálogo: PushJerk estructurado con las cargas del coach; el resto, como tarjeta con su formato original. */
function catalogWodBlocks(
  wod: CatalogWod,
  why: string,
  a: Pick<RealWodArgs, 'prs' | 'bodyweightKg' | 'loadFactor' | 'effortNote' | 'paceCue'> & { notes?: string },
): SessionBlockResult[] | null {
  const notes = a.notes ?? `${why}${a.effortNote} Ritmo: ${a.paceCue}.`;
  if (wod.origin === 'library') {
    const lw = getLibraryWod(wod.refId);
    return lw ? serveLibraryWod(lw, notes, a.prs, a.bodyweightKg, a.loadFactor) : null;
  }
  const bm = benchmarkWorkouts.find((w) => w.id === wod.refId);
  if (!bm) return null;
  // La carga que el coach propone para cada movimiento con peso (la Rx del texto es la de la fuente, en libras).
  const benchmarkLoads: Record<string, number> = {};
  for (const id of bm.movements) {
    const m = getMovementById(id);
    const kg = m ? wodMovementLoadKg(m, a.prs, a.bodyweightKg, a.loadFactor) : undefined;
    if (kg !== undefined && kg > 0) benchmarkLoads[id] = kg;
  }
  return [
      {
        block: 'wod',
        movementId: `benchmark:${bm.id}`,
        format: bm.format,
        notes: `${bm.name} — ${localizeWodText(bm.format)}. ${a.notes ? `WOD real de la programación de ${SOURCE_LABEL[wod.source]}; respeta su formato y ajusta el ritmo al RPE de hoy.` : why}${a.effortNote} Ritmo: ${a.paceCue}.`,
        wodCatalogId: wod.id,
        ...(Object.keys(benchmarkLoads).length > 0 ? { benchmarkLoads } : {}),
      },
  ];
}

/** El jueves suave de la temporada, con tus kilos; `null` si no hay o no se puede adaptar a una molestia. */
function serveSeasonEasy(week: number, avoided: Set<MovementPattern>, profile: AthleteProfile) {
  const wod = seasonEasyAt(week);
  const bodyweightKg = latestBodyweightKg(profile.bodyweightLog);
  return wod ? serveSeasonWod(wod, { avoided, loadOf: (m) => wodMovementLoadKg(m, profile.prs, bodyweightKg, 1) }) : null;
}

/** El WOD real fijado para ese día de la temporada (o el que lo sustituye), servido como cualquier WOD real. */
function serveSeasonPick(
  dateIso: string,
  week: number,
  painAvoided: Set<MovementPattern>,
  variant: number,
  a: Pick<RealWodArgs, 'prs' | 'bodyweightKg' | 'loadFactor' | 'effortNote' | 'paceCue'>,
): { blocks: SessionBlockResult[]; reasons: string[] } | null {
  const pick = seasonWodFor(dateIso, (w) => conflictsWithPain(w, painAvoided), variant);
  if (!pick) return null;
  const why = `WOD de la semana ${week} de la temporada, de la programación de ${SOURCE_LABEL[pick.wod.source]} (${pick.wod.name}).`;
  const blocks = catalogWodBlocks(pick.wod, why, a);
  if (!blocks) return null;
  const reasons = [why, ...(pick.changed ? [variant > 0 ? 'Es otro que cumple las mismas reglas que el del plan.' : 'Cambiado respecto al del plan por tu molestia o tus agujetas.'] : [])];
  return { blocks, reasons };
}

/** Las últimas sesiones registradas, de la más reciente a la más antigua, dentro de la ventana de "no repetir WODs reales". */
function recentRealWodHistory(history: SessionHistoryEntry[]): SessionHistoryEntry[] {
  return history.slice(-LIBRARY_RECENT_WINDOW).reverse();
}

function buildWodBlock(
  dayPlan: DayPlan,
  week: 1 | 2 | 3 | 4,
  trainingDaysPerWeek: 3 | 4 | 5 | 6,
  recentIds: Set<string>,
  excludePatterns: Set<MovementPattern>,
  goals: Goal[],
  isTaper: boolean,
  history: SessionHistoryEntry[],
  wodRampActive: boolean,
  prs: PersonalRecords,
  responseProfile: ResponseProfile,
  dayEmphasis: 'mixto' | 'fuerza' | 'metcon',
  /** Sistema energetico que el planificador de microciclo asigno a HOY (ver weekPlan.ts); null sin
   *  macro/plan -> cae al dominante de la fase. */
  plannedEnergy: EnergySystem | null,
  /** Dosis del dia (progresion intra-fase x onda de intensidad) — ver `DayDose`. */
  dose: DayDose,
  /** Peso corporal más reciente del atleta (kg) — para la carga RX relativa al peso corporal de los
   *  movimientos de WOD sin PR propio (thruster, S2OH, DB, KB…). null -> esos van sin carga. */
  bodyweightKg: number | null,
  /** Benchmark bloqueado para hoy si esta fecha salio como dia de test al planificar la semana (ver
   *  `planWeekLocks`) — si no resuelve a un WOD real del catalogo, se decide normal. Solo aplica a
   *  dias de benchmark; el WOD "normal" nunca se bloquea. */
  lockedBenchmarkId?: string,
  /** Factor de carga del dia (0.8-1, ver `getWodLoadFactor`) — recorta las cargas del WOD generado
   *  cuando hay fatiga acumulada / poca energia; los benchmarks se sirven siempre en su Rx oficial. */
  loadFactor = 1,
  /** Salida: el `WodFormatKind` final del WOD generado (no benchmark) — el llamador lo estampa en el
   *  bloque para que el historial recuerde que formato se hizo (variedad entre dias). */
  kindOut?: { kind?: WodFormatKind; reasons?: string[]; lockSkipped?: boolean },
  /** Dominio que manda hoy segun el plan de la semana (`MicrocyclePlan.wodDomain`); null sin macro. */
  plannedDomain?: WodDomain | null,
  /** Patrones que el accesorio de hoy ya va a cargar (ver `interferingPatterns`): el WOD los evita
   *  si le quedan alternativas, para no encadenar el mismo tiron/empuje/pierna en dos bloques. */
  softAvoidPatterns?: Set<MovementPattern>,
  /** Ajustes para la parte 1 de un dia de doble WOD (ver `buildDoubleWodDay`): sin benchmark y sin los formatos indicados (largos, o el WOD real que ya sera la parte 2). */
  opts?: {
    noBenchmark?: boolean;
    excludeKinds?: readonly WodFormatKind[];
    /** Patrones que evitan los avisos de molestia activos (sin los de interferencia con la fuerza de hoy): un WOD de referencia que los lleve no se sirve. */
    painAvoided?: Set<MovementPattern>;
    /** Programaciones de las que puede salir el WOD real de hoy (`AthleteProfile.wodSources`); ausente = todas. */
    allowedSources?: readonly WodSource[];
    /** Hay una competición cerca (ver `competition.ts`): tope de minutos del WOD, simulacro de competición y sin tests. */
    competition?: { maxMinutes: number | null; simulacro: boolean; noTests: boolean };
    /** Hoy toca un test de nivel (ver `levelTestPlan.ts`): es el WOD del día, tal cual. */
    levelTest?: { wod: BenchmarkWorkout; note: string };
  },
): SessionBlockResult[] {
  if (opts?.levelTest) {
    const { wod, note } = opts.levelTest;
    return [{ block: 'wod', movementId: `benchmark:${wod.id}`, format: wod.format, notes: note }];
  }
  // Patrones que evitan los avisos de molestia activos — SOLO los del aviso, no los de interferencia con la fuerza de
  // hoy (`excludePatterns` los mezcla): un movimiento se descarta por un aviso tambien por sus patrones secundarios
  // (`alsoPatterns`), pero la interferencia sigue siendo por patron principal.
  const painAvoided = opts?.painAvoided ?? new Set<MovementPattern>();
  // Dia de fuerza: el WOD no debe competir con el trabajo pesado de barra que ya se ha hecho —
  // formatos ciclicos de duracion acotada (nada de escaleras al fallo, chippers, complejos de
  // barra ni intervalos de carga creciente), mas monoestructural, y el patron con carga al final
  // del reparto para minimizar solapamiento.
  const lowInterferenceWod = dayEmphasis === 'fuerza';
  const recentBenchmarkIds = new Set(
    [...recentIds].filter((id) => id.startsWith('benchmark:')).map((id) => id.replace('benchmark:', '')),
  );

  const competicionGoal = pickPriorityGoal(goals, (g) => g.type === 'preparar-competicion');
  const competicionProgress = competicionGoal ? getGoalProgress(competicionGoal, history) : 0;
  // Perfil de respuesta: si el RPE del atleta da poca señal, el coach tiene menos feedback real de
  // cuanto se esta exigiendo — asi que fuerza menos testeo extra a maximo esfuerzo (solo muy cerca
  // de la competicion) y se apoya mas en el ACWR.
  const rpeUnreliable = responseProfile.rpe.reliability < 0.7;
  // En taper no se fuerza testeo extra: un coach real no busca fatiga nueva a dias de competir.
  // Tampoco durante la rampa de vuelta: un test/retest a maximo esfuerzo es justo lo que se quiere
  // evitar mientras el atleta esta cogiendo ritmo de nuevo.
  const forceBenchmarkByGoal =
    !isTaper &&
    !wodRampActive &&
    Boolean(competicionGoal) &&
    (competicionProgress > (rpeUnreliable ? 0.9 : 0.8) ||
      ((competicionGoal!.emphasis === 'intensivo' || competicionProgress > (rpeUnreliable ? 0.6 : 0.4)) &&
        isEmphasisDay(dayPlan.trainingDayIndex)));

  // En semana pico se testea mas: un segundo dia de benchmark a mitad de la semana de entreno — pero
  // no si no nos fiamos del RPE (ver arriba).
  const isPeakWeekExtraBenchmark =
    !wodRampActive && !rpeUnreliable && week === 3 && dayPlan.trainingDayIndex === Math.floor(trainingDaysPerWeek / 2);

  // Objetivo de esfuerzo del metcon de esta semana del meso — se añade a la nota, sea WOD generado o benchmark.
  const effort = WOD_EFFORT_BY_WEEK[week];
  const effortNote = ` Esfuerzo de hoy: RPE ~${effort.rpe} — ${effort.intent}.`;

  // Con la seleccion de WODs reales encendida, el empuje de un objetivo de competicion ya no convierte cada dia en un
  // benchmark al azar: esos dias eligen un WOD real que encaje con hoy, preferente de programaciones de competicion
  // (ver `pickRealWod`). Siguen siendo benchmark el dia 0 de la semana y el extra de la semana pico.
  // Con la competicion cerca (pico, taper…) no hay dias de test: ni benchmark de referencia ni retest. El simulacro lo elige
  // el WOD real de competicion de mas abajo.
  const competitionNoTests = Boolean(opts?.competition?.noTests || opts?.competition?.simulacro);
  if (!wodRampActive && !opts?.noBenchmark && !competitionNoTests && (dayPlan.trainingDayIndex === 0 || isPeakWeekExtraBenchmark || (forceBenchmarkByGoal && !realWodSelection))) {
    // Retest deliberado: si el benchmark real mas atrasado lleva RETEST_INTERVAL dias de benchmark
    // sin repetirse, hoy se vuelve a hacer ese mismo para medir progreso real contra una marca anterior.
    // Aviso de molestia: un benchmark es una pieza unica de formato fijo, asi que si lleva algo que el aviso
    // evita (comba, carrera, saltos, sentadillas con rodilla...) no se sirve — ni el bloqueado, ni el retest, ni
    // el sembrado —: se elige otro, y si ninguno vale, hoy es un WOD generado que ya respeta el aviso.
    const isUsable = (w: BenchmarkWorkout) =>
      !usesExcludedMovement(w.movements, w.format) && !isTeamWod(w.format) && !benchmarkConflictsWithPain(w, painAvoided, getMovementById);
    const rawRetest = !isTaper ? findRetestCandidate(history) : null;
    const retestCandidate = rawRetest && isUsable(rawRetest.wod) ? rawRetest : null;
    const isRetestDue = retestCandidate ? benchmarkDaysSince(history, retestCandidate.prevDate) >= RETEST_INTERVAL : false;

    // Dia de test bloqueado al planificar la semana: se sirve el mismo benchmark siempre, sin pasar
    // por la cascada de retest/siembra/pick libre — igual que un movimiento de fuerza/oly bloqueado.
    const rawLocked = lockedBenchmarkId ? benchmarkWorkouts.find((w) => w.id === lockedBenchmarkId) : undefined;
    const lockedWod = rawLocked && isUsable(rawLocked) ? rawLocked : undefined;
    if (rawLocked && !lockedWod && kindOut) kindOut.lockSkipped = true;
    if (lockedWod) {
      if (retestCandidate && retestCandidate.wod.id === lockedWod.id) {
        const { prevDate, prevResult } = retestCandidate;
        const chaseNote = retestChaseNote(lockedWod.scoreType, prevResult);
        return [
          {
            block: 'wod',
            movementId: `benchmark:${lockedWod.id}`,
            format: lockedWod.format,
            notes: `${lockedWod.name} — ${localizeWodText(lockedWod.format)}. Retest: tu marca del ${formatIsoDateShort(prevDate)} fue ${retestPrevText(prevResult)}. ${chaseNote}${effortNote}`,
          },
        ];
      }
      return [
        {
          block: 'wod',
          movementId: `benchmark:${lockedWod.id}`,
          format: lockedWod.format,
          notes: `${lockedWod.name} — ${localizeWodText(lockedWod.format)}. WOD de referencia: usa el resultado para medir tu progreso real.${effortNote}`,
        },
      ];
    }

    if (retestCandidate && isRetestDue) {
      const { wod, prevDate, prevResult } = retestCandidate;
      const chaseNote = retestChaseNote(wod.scoreType, prevResult);
      return [
        {
          block: 'wod',
          movementId: `benchmark:${wod.id}`,
          format: wod.format,
          notes: `${wod.name} — ${localizeWodText(wod.format)}. Retest: tu marca del ${formatIsoDateShort(prevDate)} fue ${retestPrevText(prevResult)}. ${chaseNote}${effortNote}`,
        },
      ];
    }

    if (!isTaper && !retestCandidate) {
      // Aun no hay ningun benchmark real (girl/hero/open) con marca registrada en el historial
      // visible: sembramos uno real hoy, cada RETEST_INTERVAL dias de benchmark, en vez de dejarlo
      // al azar entre un pool dominado por piezas custom sin identidad propia que comparar.
      const benchmarkDayCount = countBenchmarkDaySessions(history);
      const dueForSeed = benchmarkDayCount > 0 && benchmarkDayCount % RETEST_INTERVAL === 0;
      if (dueForSeed) {
        const realPool = benchmarkWorkouts.filter(
          (w) => w.category !== 'custom' && benchmarkHasExplicitScheme(w) && !recentBenchmarkIds.has(w.id) && isUsable(w)
        );
        const seedPool =
          realPool.length > 0
            ? realPool
            : benchmarkWorkouts.filter((w) => w.category !== 'custom' && benchmarkHasExplicitScheme(w) && isUsable(w));
        if (seedPool.length > 0) {
          const wod = pickSmartBenchmark(seedPool, week, getLastBenchmarkDomain(history));
          return [
            {
              block: 'wod',
              movementId: `benchmark:${wod.id}`,
              format: wod.format,
              notes: `${wod.name} — ${localizeWodText(wod.format)}. Benchmark de referencia: registra bien tu marca, en unas semanas lo repetimos para medir progreso real.${effortNote}`,
            },
          ];
        }
      }
    }

    const completeBenchmarks = benchmarkWorkouts.filter((w) => !w.testOnly && benchmarkHasExplicitScheme(w) && isUsable(w));
    const freshBenchmarks = completeBenchmarks.filter((w) => !recentBenchmarkIds.has(w.id));
    const pool = freshBenchmarks.length > 0 ? freshBenchmarks : completeBenchmarks;
    // Con un aviso activo puede no quedar ningun benchmark valido (hoy no hay); sin aviso `pool` nunca esta vacio.
    if (pool.length > 0) {
      const wod = pickSmartBenchmark(pool, week, getLastBenchmarkDomain(history));
      return [
        {
          block: 'wod',
          movementId: `benchmark:${wod.id}`,
          format: wod.format,
          notes: `${wod.name} — ${localizeWodText(wod.format)}. WOD de referencia: usa el resultado para medir tu progreso real.${effortNote}`,
        },
      ];
    }
  }

  const filtered = getMovementsByBlock('wod').filter((m) => !excludePatterns.has(m.pattern) && !avoidsMovement(painAvoided, m));
  const pool = filtered.length >= 3 ? filtered : getMovementsByBlock('wod');

  const baseDomain = WOD_TIME_DOMAIN[week];
  const isPeakWeek = week === 3;

  // Periodizacion del acondicionamiento en dos niveles: la FASE marca el sistema energetico
  // dominante y el planificador de microciclo ROTA el sistema de cada dia a su alrededor (para no
  // encadenar el mismo estimulo dos dias seguidos). El plan resultante ajusta la duracion sobre el
  // time domain de la semana, empuja mas o menos cardio ciclico y sesga que formatos salen. Sin
  // plan de dia (no deberia pasar en el motor periodizado) cae al dominante de la fase.
  const energy = plannedEnergy ? resolveEnergySystemPlan(plannedEnergy) : resolveEnergySystem(week);
  const emphasisScale = EMPHASIS_WOD_SCALE[dayEmphasis];
  // Escala total del WOD: fase (duracion del sistema energetico) x enfasis del dia x dosis del dia
  // (progresion intra-fase + onda de intensidad), acotada de golpe para que los tres factores no se
  // compongan hasta un extremo (un AMRAP de 30 min o de 4).
  const wodScale = clampDose(energy.durationScale * emphasisScale * dose.wodVolume, 0.6, 1.35);
  const timeDomain: WodTimeDomain = {
    rounds: Math.max(2, Math.round(baseDomain.rounds * wodScale)),
    amrapMin: Math.max(lowInterferenceWod ? 8 : 6, Math.round(baseDomain.amrapMin * wodScale)),
    emomMin: Math.max(lowInterferenceWod ? 8 : 6, Math.round(baseDomain.emomMin * wodScale)),
  };

  // WOD REAL de una programación (ver `pickRealWod`): es lo normal; el generador de abajo es el último recurso. El
  // día de doble WOD (`excludeKinds` con 'library') mantiene su pieza corta generada, de momento.
  if (realWodSelection && !opts?.excludeKinds?.includes('library')) {
    // Cómo llegas hoy: el factor de carga (0,8-1) ya resume readiness, ACWR y RPE reciente; la descarga y la rampa de vuelta piden WODs ligeros.
    const lightPref = Math.min(
      1,
      Math.max(0, (1 - loadFactor) / 0.15, week === 4 ? 0.6 : 0, wodRampActive ? 0.7 : 0, dose.dayIntensity === 'baja' ? 0.25 : 0),
    );
    // Mismo criterio conservador que el generador: sin dominio líder en días de fuerza, ni "barra manda" en pico/descarga.
    const leadDomainToday: WodDomain | null = plannedDomain && !lowInterferenceWod && !(plannedDomain === 'weighted' && week > 2) ? plannedDomain : null;
    // Competicion cerca: el simulacro es un WOD de programacion de competicion de ~16 min a tope (de las fuentes de
    // competicion que el atleta tenga permitidas); en el taper y la activacion hay un tope de minutos.
    const comp = opts?.competition;
    const simulacro = Boolean(comp?.simulacro);
    const competitionSources: WodSource[] = ['mayhem', 'invictus', 'comptrain'];
    const simulacroSources = opts?.allowedSources ? opts.allowedSources.filter((s) => competitionSources.includes(s)) : competitionSources;
    const real = pickRealWod({
      ctx: {
        targetMin: simulacro ? 16 : Math.min(timeDomain.amrapMin, comp?.maxMinutes ?? Infinity),
        energy: energy.system,
        leadDomain: leadDomainToday,
        lowInterference: lowInterferenceWod,
        lightPref: simulacro ? Math.min(lightPref, 0.2) : lightPref,
        // Objetivo de competición activo y en su recta final (segunda mitad del plazo, pico o taper): programaciones de competición.
        competitionPeak: Boolean(comp) || (Boolean(competicionGoal) && (week === 3 || isTaper || competicionProgress >= 0.5)),
        excludePatterns,
        // Lo que ya carga el accesorio de hoy y la halterofilia (el oly va casi todos los dias): el WOD los esquiva si puede.
        softAvoidPatterns: new Set<MovementPattern>([...(softAvoidPatterns ?? []), 'olyLift']),
        painAvoided,
        allowedSources: simulacro && simulacroSources.length > 0 ? simulacroSources : opts?.allowedSources,
      },
      history,
      recentBenchmarkIds,
      prs,
      bodyweightKg,
      loadFactor,
      effortNote,
      paceCue: energy.paceCue,
    });
    if (real) {
      if (kindOut) {
        kindOut.kind = 'library';
        kindOut.reasons?.push(...real.reasons);
        if (simulacro) kindOut.reasons?.push('Simulacro de competición: haz el WOD con la estrategia que usarás el día de la prueba — ritmo repetible, transiciones limpias y sin sprint inicial.');
      }
      return real.blocks;
    }
  }

  // Semana pico: formatos cortos e intensos, sin chipper largo ni escalera de acumulacion de volumen.
  // Rampa de vuelta: mismo criterio que la semana pico, por la razon contraria — nada de formatos
  // largos de alto volumen mientras el atleta esta cogiendo ritmo de nuevo.
  // Memoria de formato: los ultimos WODS_FORMAT_MEMORY formatos hechos se descartan del sorteo (un
  // coach real no te pone dos AMRAP seguidos). Si no queda ninguno libre se sortea sobre todos.
  const recentFormatKinds = new Set(
    history
      .filter((e) => e.wodFormatKind)
      .slice(-WOD_FORMAT_MEMORY)
      .map((e) => e.wodFormatKind as WodFormatKind),
  );
  const isChipperDay =
    !isPeakWeek &&
    !wodRampActive &&
    !lowInterferenceWod &&
    !recentFormatKinds.has('chipper') &&
    !opts?.excludeKinds?.includes('chipper') &&
    rng() < 0.15;
  const regularFormatsAll: { label: string; kind: WodFormatKind }[] = [
    { label: `For Time (${timeDomain.rounds} rondas)`, kind: 'forTime' },
    { label: `AMRAP ${timeDomain.amrapMin} min`, kind: 'amrap' },
    { label: `EMOM ${timeDomain.emomMin} min (movimientos alternos)`, kind: 'emom' },
    { label: `Cada 3:00 x ${timeDomain.rounds} rondas`, kind: 'interval' },
    // "Al máximo" (puntúa reps): esfuerzo real acotado — fuera de descarga, rampa y día de fuerza.
    ...(energy.system !== 'recuperacion' && !wodRampActive && !lowInterferenceWod
      ? [{ label: `Al máximo · ${timeDomain.rounds} x 3:00 (1:00 descanso) — puntúa reps totales`, kind: 'maxReps' as WodFormatKind }]
      : []),
    // Cardio chipper: solo en días de base aeróbica (puro motor monoestructural).
    ...(energy.system === 'base-aerobica' && !lowInterferenceWod && !isPeakWeek && !wodRampActive
      ? [{ label: 'Cardio chipper — 3 bloques descendentes', kind: 'cardioChipper' as WodFormatKind }]
      : []),
    ...(isPeakWeek || wodRampActive || lowInterferenceWod
      ? []
      : [
          { label: `Sándwich — entrada + ${timeDomain.rounds} rondas + salida`, kind: 'sandwich' as WodFormatKind },
          // Varias entradas en el sorteo (ver LIBRARY_FORMAT_WEIGHT). Nunca en recuperacion.
          ...(energy.system === 'recuperacion'
            ? []
            : [
                ...Array.from({ length: LIBRARY_FORMAT_WEIGHT }, () => ({ label: 'WOD real (biblioteca PushJerk)', kind: 'library' as WodFormatKind })),
              ]),
          { label: `Escalera ascendente · ${timeDomain.rounds} rondas (+3 reps/ronda)`, kind: 'ladder' as WodFormatKind },
          { label: 'For Time', kind: 'descendingLadder' as WodFormatKind },
          { label: 'For Time', kind: 'ascendingLadder' as WodFormatKind },
          { label: 'Cada 3:00 hasta el fallo (+3 reps/ronda)', kind: 'risingInterval' as WodFormatKind },
          { label: 'Cada 1:30 hasta el fallo (+peso cada ronda)', kind: 'risingLoadInterval' as WodFormatKind },
          { label: `${DESCENDING_LADDER_FILLER_STEPS.join('-')} + peaje`, kind: 'descendingLadderFiller' as WodFormatKind },
          { label: `AMRAP ${timeDomain.amrapMin} min — escalera + peaje`, kind: 'ascendingLadderFiller' as WodFormatKind },
          { label: `${timeDomain.rounds} Rondas — Tríada de barra`, kind: 'barbellComplex' as WodFormatKind },
        ]),
  ];
  const regularFormats = opts?.excludeKinds ? regularFormatsAll.filter((f) => !opts.excludeKinds!.includes(f.kind)) : regularFormatsAll;
  // Sesgo de formato por sistema energetico: los formatos que la fase favorece pesan ~3x, sin
  // excluir el resto (misma filosofia que pickVariedWithPreference). Opera dentro de la lista ya
  // filtrada por pico/rampa, asi que nunca reintroduce un formato descartado.
  const freshFormats = regularFormats.filter((f) => !recentFormatKinds.has(f.kind));
  const candidateFormats = freshFormats.length > 0 ? freshFormats : regularFormats;
  const preferredFormats = candidateFormats.filter((f) => energy.preferFormats.includes(f.kind));
  const formatPool = preferredFormats.length > 0 ? [...candidateFormats, ...preferredFormats, ...preferredFormats] : candidateFormats;
  let chosenFormat = isChipperDay
    ? { label: 'Chipper — 1 ronda completa', kind: 'chipper' as WodFormatKind }
    : formatPool[Math.floor(rng() * formatPool.length)];
  if (kindOut) kindOut.kind = chosenFormat.kind;
  // Escalera compartida, ascendente o descendente — misma pareja de movimientos, misma cifra de
  // reps para los dos, solo cambia si cuenta hacia arriba o hacia abajo (Fran/Diane/Elizabeth son
  // descendentes; "Climb the Ladder" es la version ascendente del mismo patron).
  const isSharedLadder = chosenFormat.kind === 'descendingLadder' || chosenFormat.kind === 'ascendingLadder';
  // Esta pareja es siempre eso, una pareja, nunca un triplete.
  const movementCount = chosenFormat.kind === 'chipper' ? 5 : isSharedLadder ? 2 : 3;

  const resistenciaGoal = pickPriorityGoal(goals, (g) => g.type === 'elevar-resistencia');
  const resistenciaProgress = resistenciaGoal ? getGoalProgress(resistenciaGoal, history) : 0;
  // Suelo de cardio ciclico por fase (base aerobica y descarga empujan 2 monoestructurales); un
  // objetivo de resistencia puede subirlo mas.
  let monoTarget = energy.monoFloor;
  if (resistenciaGoal) {
    const emphasisTarget = resistenciaGoal.emphasis === 'intensivo' ? 2 : 1;
    const progressTarget = resistenciaProgress > 0.5 ? 2 : 1;
    monoTarget = Math.max(monoTarget, emphasisTarget, progressTarget);
  }
  // Dia de fuerza: al menos 2 de los 3 movimientos ciclicos -> el metcon corto queda aerobico y de
  // bajo impacto, sin volver a exigir los patrones que ya han cargado en la barra.
  if (lowInterferenceWod) monoTarget = Math.max(monoTarget, 2);
  // "Al máximo" se puntúa contando reps -> conviene que la mayoría sean movimientos contables
  // (gimnástico + con carga), no dos monoestructurales.
  if (chosenFormat.kind === 'maxReps') monoTarget = 1;

  // Dominio que el microciclo asigno a HOY (ver `planWodDomains`): la semana reparte quien manda —
  // barra, gimnasticos o cardio— para que el conjunto de WODs quede equilibrado. El dominio que manda
  // aporta 2 de los 3 movimientos. No aplica a escaleras compartidas (pareja fija barra+gimnastico) ni
  // a dias de fuerza; y en pico/descarga (semana > 2) "barra manda" se ignora — mismo criterio
  // conservador que `domainCycle`.
  // Barra/gimnasticos solo mandan si quedan >=2 huecos no ciclicos: un suelo de cardio alto (base
  // aerobica, objetivo de resistencia) los deja en 1 y el dominio "lider" no se puede cumplir.
  const leadDomain: WodDomain | null =
    plannedDomain &&
    !lowInterferenceWod &&
    !isSharedLadder &&
    !(plannedDomain === 'weighted' && week > 2) &&
    (plannedDomain === 'monostructural' || movementCount - monoTarget >= 2)
      ? plannedDomain
      : null;
  if (leadDomain === 'monostructural' && chosenFormat.kind !== 'maxReps') {
    monoTarget = Math.max(monoTarget, Math.min(2, movementCount - 1));
  }

  // Mismo mecanismo de sesgo que ya usan fuerza y skill (goalPreference + pickVariedWithPreference):
  // si el atleta tiene un objetivo de fuerza/potencia sobre un lift que ademas es de los habilitados
  // para WOD (ver WOD_BARBELL_LOAD_PERCENT), ese lift aparece con mas frecuencia como el movimiento
  // "con carga" del WOD, no solo en su bloque de fuerza dedicado. Si el objetivo no aplica a ningun
  // lift de WOD (p.ej. un objetivo de gimnasticos), preferChance queda a 0 y no cambia nada.
  const wodLiftPref = goalPreference(goals, (m) => m.id in WOD_BARBELL_LOAD_PERCENT, history);

  // El objetivo de tiempo/rondas/reps se calibra con lo que el atleta ya ha rendido en Rx frente a la
  // estimacion base del motor (ver `getWodPerformance`) — el liston deja de ser el de un atleta medio.
  const estimateTarget: typeof estimateWodTarget = (input) => {
    const base = estimateWodTarget(input);
    return base ? calibrateWodTarget(base, getWodPerformance(history, input.kind)) : base;
  };

  // Trifecta clasica de CrossFit: 1 gimnastico + 1 con carga + 1 monoestructural cuando es posible.
  // Interferencia entre bloques: si el accesorio de hoy ya carga un tiron/empuje/pierna, el WOD lo
  // evita mientras le queden alternativas (>=3 por dominio; si no, se queda el pool entero).
  let overlapAvoided = false;
  const avoidOverlap = (domainPool: Movement[]): Movement[] => {
    if (!softAvoidPatterns || softAvoidPatterns.size === 0) return domainPool;
    const free = domainPool.filter((m) => !softAvoidPatterns.has(m.pattern));
    if (free.length === domainPool.length || free.length < Math.min(3, domainPool.length)) return domainPool;
    overlapAvoided = true;
    return free;
  };
  const gymnasticsPool = avoidOverlap(pool.filter((m) => getWodDomain(m.id) === 'gymnastics'));
  const weightedPool = avoidOverlap(pool.filter((m) => getWodDomain(m.id) === 'weighted'));
  const monoPool = avoidOverlap(pool.filter((m) => getWodDomain(m.id) === 'monostructural'));
  // Orden de relleno segun fase del macrociclo: en acumulacion/intensificacion (semana 1-2) hay mas
  // margen para tolerar volumen de barra, asi que "con carga" se prueba primero; en pico/descarga
  // (semana 3-4) se prueba al final — mismo criterio conservador que ya usa el resto del motor esas
  // semanas (nada de chipper ni escalera), aqui aplicado a que domina el WOD en vez de a su formato.
  const domainCycle =
    lowInterferenceWod || week > 2 ? [gymnasticsPool, monoPool, weightedPool] : [weightedPool, gymnasticsPool, monoPool];

  const title = generateWodName();
  const wodRampNote = wodRampActive ? ' Rampa de vuelta activa — formato más suave a propósito.' : '';
  // Nota del WOD: consejo de cómo atacar el formato (la versión cuantificada cuando la hay, si no la
  // táctica genérica) + objetivo de esfuerzo de la semana del meso (RPE) + pista de ritmo del sistema
  // energético del día. El énfasis del día y el "por qué" del sistema energético van a `coachReasons`.
  const quantCue = wodQuantCue(chosenFormat.kind, timeDomain);
  const howToAttack = quantCue || WOD_FORMAT_RATIONALE[chosenFormat.kind];
  const wodLoadNote =
    loadFactor < 0.98
      ? ` Cargas del WOD ~${Math.round((1 - loadFactor) * 100)}% por debajo del Rx habitual hoy (fatiga acumulada / poca energía) — mejor mover ligero y rápido que pesado y roto.`
      : '';
  let notes = `${howToAttack}${effortNote} Ritmo: ${energy.paceCue}.${wodRampNote}${wodLoadNote}`;

  if (chosenFormat.kind === 'cardioChipper') {
    // 3 bloques descendentes de puro monoestructural. Se eligen 2-3 monos con base conocida,
    // bloqueando cuasi-sinónimos (single + double under no van juntos).
    const chipperPool = monoPool.filter((m) => m.id in CARDIO_CHIPPER_BASE);
    const usedChipper = new Set(recentIds);
    const monos: Movement[] = [];
    for (let i = 0; i < 3; i++) {
      const blocked = wodSynonymBlockedIds(monos.map((m) => m.id));
      const cand = chipperPool.filter((m) => !monos.includes(m) && !blocked.has(m.id));
      const pick = pickVaried(cand, usedChipper);
      if (!pick) break;
      monos.push(pick);
      usedChipper.add(pick.id);
    }
    if (monos.length >= 2) {
      const unitLabel = (u: 'm' | 'cal' | 'reps') => (u === 'm' ? 'm' : u === 'cal' ? 'cal' : 'reps');
      const chipperEntries = monos.map((m) => {
        const base = CARDIO_CHIPPER_BASE[m.id];
        const tiers = CARDIO_CHIPPER_TIERS.map((f) => Math.round((base.amount * f) / 10) * 10);
        return { movementId: m.id, reps: `${tiers.join('-')} ${unitLabel(base.unit)}` };
      });
      const ccTarget = estimateTarget({ kind: 'cardioChipper', entries: chipperEntries, timeDomain });
      const ccNotes = ccTarget ? `${notes} ${ccTarget.note}` : notes;
      const field = wodTargetField(ccTarget);
      return chipperEntries.map((e) => ({
        block: 'wod' as const,
        movementId: e.movementId,
        reps: e.reps,
        format: chosenFormat.label,
        title,
        notes: ccNotes,
        wodTarget: field,
      }));
    }
    // Pool de monoestructurales con base insuficiente hoy — cae al reparto normal de abajo.
  }

  if (chosenFormat.kind === 'barbellComplex') {
    const usedForComplex = new Set(recentIds);
    // "Triada de barra": los tres tienen que ser de barra con carga por PR (WOD_BARBELL_LOAD_PERCENT). El
    // dominio "con carga" tambien incluye mancuernas, kettlebells y acarreos, que no son barra y ademas
    // saldrian sin peso — la nota y la etiqueta prometen una cosa y el WOD seria otra.
    const barbellPool = weightedPool.filter((m) => m.id in WOD_BARBELL_LOAD_PERCENT);
    // Uno a uno, bloqueando cuasi-sinonimos: tres variantes del mismo clean no son una triada.
    const mains: Movement[] = [];
    for (let i = 0; i < 3; i++) {
      const blocked = wodSynonymBlockedIds(mains.map((m) => m.id));
      const pick = pickVaried(
        barbellPool.filter((m) => !mains.includes(m) && !blocked.has(m.id)),
        usedForComplex,
      );
      if (!pick) break;
      mains.push(pick);
      usedForComplex.add(pick.id);
    }
    const filler = pickVaried(monoPool, usedForComplex);
    if (mains.length === 3 && filler) {
      const bcTarget = estimateTarget({
        kind: 'barbellComplex',
        entries: [...mains, filler].map((m) => ({ movementId: m.id, reps: WOD_PRESCRIPTION[m.id] ?? '8-10' })),
        timeDomain,
      });
      return buildBarbellComplexEntries(
        mains,
        filler,
        prs,
        bodyweightKg,
        chosenFormat.label,
        title,
        bcTarget ? `${notes} ${bcTarget.note}` : notes,
        wodTargetField(bcTarget),
        loadFactor,
      );
    }
    // No hay suficiente variedad de movimientos con carga distintos hoy (pool filtrado muy corto) —
    // cae al reparto normal de abajo en vez de forzar una triada incompleta.
  }

  if (chosenFormat.kind === 'library') {
    // WOD real de la biblioteca: se sirven sus movimientos y cantidades tal cual, con las cargas del
    // coach (PR / peso corporal / autorregulacion) en vez de las Rx en lb del texto original.
    const usedLibrary = new Set(
      history
        .slice(-LIBRARY_RECENT_WINDOW)
        .map((e) => e.wodLibraryId)
        .filter((id): id is string => Boolean(id)),
    );
    const candidates = libraryWods.filter((w) => {
      if (usedLibrary.has(w.id) || w.lines.length > LIBRARY_MAX_LINES) return false;
      return w.lines.every(([id]) => {
        const m = getMovementById(id);
        return m !== undefined && !excludePatterns.has(m.pattern) && !avoidsMovement(painAvoided, m);
      });
    });
    // Interferencia con el accesorio de hoy: mismo criterio que `avoidOverlap` — se evita el patron que ya
    // carga el accesorio mientras queden alternativas.
    const overlapsAccessory = (w: LibraryWod) =>
      softAvoidPatterns !== undefined && w.lines.some(([id]) => softAvoidPatterns.has(getMovementById(id)!.pattern));
    const freeCandidates = candidates.filter((w) => !overlapsAccessory(w));
    const eligible = freeCandidates.length >= 3 ? freeCandidates : candidates;
    if (eligible.length > 0) {
      const scored = eligible.map((w) => {
        const moves = w.lines.map(([id]) => getMovementById(id)!);
        const monoCount = moves.filter((m) => getWodDomain(m.id) === 'monostructural').length;
        const leadOk = leadDomain ? moves.filter((m) => getWodDomain(m.id) === leadDomain).length >= 2 : false;
        const noOverlap = !softAvoidPatterns || moves.every((m) => !softAvoidPatterns.has(m.pattern));
        return { w, weight: 1 + (leadOk ? 2 : 0) + (noOverlap ? 1 : 0) + (monoCount >= energy.monoFloor ? 1 : 0), leadOk, noOverlap };
      });
      let roll = rng() * scored.reduce((s, c) => s + c.weight, 0);
      const pick = scored.find((c) => (roll -= c.weight) < 0) ?? scored[scored.length - 1];
      const w = pick.w;
      if (kindOut?.reasons) {
        kindOut.reasons.push(`Hoy toca un WOD real de la programación de PushJerk (${w.date}), no uno generado.`);
        if (pick.leadOk && leadDomain) kindOut.reasons.push(`Encaja con el foco de la semana: ${WOD_LEAD_LABEL[leadDomain]}.`);
      }
      return serveLibraryWod(w, notes, prs, bodyweightKg, loadFactor);
    }
    // Sin WOD real compatible hoy (dolor / patrones excluidos / todos recientes) — cae al reparto normal.
  }

  if (chosenFormat.kind === 'sandwich') {
    // Entrada + N rondas de pareja barra/gimnastico + salida: el mismo cardio abre y cierra el WOD.
    // Cantidad de entrada = mitad del primer tramo del cardio chipper (misma tabla de bases).
    const usedForSandwich = new Set(recentIds);
    const cardioPool = monoPool.filter((m) => m.id in CARDIO_CHIPPER_BASE);
    const main = pickVariedWithPreference(preferRepBased(weightedPool), usedForSandwich, wodLiftPref.movementId, wodLiftPref.preferChance);
    if (main) {
      usedForSandwich.add(main.id);
      const gymPool = preferRepBased(gymnasticsPool).filter((m) => !wodSynonymBlockedIds([main.id]).has(m.id));
      const gymPref = bestAffinityPartner([main.id], gymPool);
      const partner = gymPref ? pickVariedWithPreference(gymPool, usedForSandwich, gymPref, 0.5) : pickVaried(gymPool, usedForSandwich);
      if (partner) {
        usedForSandwich.add(partner.id);
        const cardioPref = bestAffinityPartner([main.id, partner.id], cardioPool);
        const cardio = cardioPref ? pickVariedWithPreference(cardioPool, usedForSandwich, cardioPref, 0.5) : pickVaried(cardioPool, usedForSandwich);
        if (cardio) {
          const base = CARDIO_CHIPPER_BASE[cardio.id];
          const amount = Math.max(10, Math.round((base.amount * CARDIO_CHIPPER_TIERS[2]) / 10) * 10);
          const cardioReps = base.unit === 'm' ? `${amount} m` : base.unit === 'cal' ? `${amount} cal` : String(amount);
          const middle = [main, partner];
          const swEntries = [
            { movementId: cardio.id, reps: cardioReps },
            ...middle.map((m) => ({ movementId: m.id, reps: WOD_PRESCRIPTION[m.id] ?? '12-15' })),
            { movementId: cardio.id, reps: cardioReps },
          ];
          const swTarget = estimateTarget({ kind: 'sandwich', entries: swEntries, timeDomain });
          const swNotes = swTarget ? `${notes} ${swTarget.note}` : notes;
          const field = wodTargetField(swTarget);
          const loads = new Map(middle.map((m) => [m.id, wodMovementLoadKg(m, prs, bodyweightKg, loadFactor)]));
          return swEntries.map((e, i) => ({
            block: 'wod' as const,
            movementId: e.movementId,
            reps: e.reps,
            loadKg: i === 0 || i === swEntries.length - 1 ? undefined : loads.get(e.movementId),
            format: chosenFormat.label,
            title,
            notes: swNotes,
            wodTarget: field,
          }));
        }
      }
    }
    // Sin pareja o cardio con base hoy (pool corto tras excluir patrones) — cae al reparto normal.
  }

  if (chosenFormat.kind === 'risingLoadInterval') {
    // Solo movimientos con PR real detras (WOD_BARBELL_LOAD_PERCENT) — subir peso cada ronda no
    // tiene sentido sobre un movimiento sin una referencia de carga propia.
    const barbellCandidates = weightedPool.filter((m) => m.id in WOD_BARBELL_LOAD_PERCENT);
    const usedForRisingLoad = new Set(recentIds);
    const barbell = pickVariedWithPreference(barbellCandidates, usedForRisingLoad, wodLiftPref.movementId, wodLiftPref.preferChance);
    if (barbell) {
      usedForRisingLoad.add(barbell.id);
      const fixed = pickVaried(gymnasticsPool, usedForRisingLoad);
      const prKey = resolveStrengthPRKey(barbell) ?? resolveOlyPRKey(barbell);
      if (fixed && prKey) {
        const rlTarget = estimateTarget({
          kind: 'risingLoadInterval',
          entries: [barbell, fixed].map((m) => ({ movementId: m.id, reps: WOD_PRESCRIPTION[m.id] ?? '5-8' })),
          timeDomain,
        });
        return buildRisingLoadIntervalEntries(
          barbell,
          fixed,
          WOD_BARBELL_LOAD_PERCENT[barbell.id],
          prs[prKey] * loadFactor,
          chosenFormat.label,
          title,
          rlTarget ? `${notes} ${rlTarget.note}` : notes,
        );
      }
    }
    // Sin candidatos con PR hoy (patron excluido, etc.) — cae al reparto normal de abajo.
  }

  if (chosenFormat.kind === 'descendingLadderFiller' || chosenFormat.kind === 'ascendingLadderFiller') {
    const isAscending = chosenFormat.kind === 'ascendingLadderFiller';
    const mainPool = preferRepBased(rng() < 0.5 ? weightedPool : gymnasticsPool);
    const usedForLadder = new Set(recentIds);
    const main = pickVariedWithPreference(mainPool, usedForLadder, wodLiftPref.movementId, wodLiftPref.preferChance);
    if (main) {
      usedForLadder.add(main.id);
      const fillerPref = bestAffinityPartner([main.id], monoPool);
      const filler = fillerPref
        ? pickVariedWithPreference(monoPool, usedForLadder, fillerPref, 0.5)
        : pickVaried(monoPool, usedForLadder);
      if (filler) {
        const steps = isAscending ? ASCENDING_LADDER_FILLER_STEPS : DESCENDING_LADDER_FILLER_STEPS;
        const loadKg = wodMovementLoadKg(main, prs, bodyweightKg, loadFactor);
        const lfTarget = estimateTarget({
          kind: chosenFormat.kind,
          entries: [
            { movementId: main.id, reps: String(steps[0]) },
            { movementId: filler.id, reps: WOD_PRESCRIPTION[filler.id] ?? '10 cal' },
          ],
          timeDomain,
          fillerSteps: steps,
        });
        const baseNotes = lfTarget ? `${notes} ${lfTarget.note}` : notes;
        const laddedNotes = isAscending ? `${baseNotes} Sigue +2 reps cada escalón hasta que se acabe el reloj.` : baseNotes;
        return buildLadderFillerEntries(main, filler, steps, loadKg, chosenFormat.label, title, laddedNotes, wodTargetField(lfTarget));
      }
    }
    // Sin candidatos suficientes hoy (pool corto tras excluir patrones) — cae al reparto normal.
  }

  // Los formatos especiales de arriba (cardioChipper, barbellComplex, risingLoadInterval, las
  // escaleras con peaje) devuelven pronto si su construccion especifica funciona. Si el codigo llega
  // hasta aqui con uno de esos kinds, es que fallo (pool corto tras excluir patrones/recientes) y
  // toca el reparto generico de abajo — pero `format`/`notes` seguian describiendo el formato
  // especial que NO se va a construir (bug real: "tres movimientos de barra" en la nota cuando el
  // reparto generico solo metio 1). Se sustituyen aqui por los de un For Time generico, acorde a lo
  // que de verdad se va a montar.
  const FALLBACK_PRONE_KINDS = new Set<WodFormatKind>([
    'cardioChipper',
    'barbellComplex',
    'risingLoadInterval',
    'descendingLadderFiller',
    'ascendingLadderFiller',
    'sandwich',
    'library',
  ]);
  if (FALLBACK_PRONE_KINDS.has(chosenFormat.kind)) {
    // Formato generico de reemplazo: el primero de la lista que no haya salido en los ultimos WODs
    // (respeta la memoria de formato tambien aqui); forTime si todos han salido.
    const forTimeFormat = regularFormats.find((f) => f.kind === 'forTime')!;
    chosenFormat =
      (['forTime', 'amrap', 'interval', 'emom'] as const)
        .map((k) => regularFormats.find((f) => f.kind === k))
        .find((f) => f && !recentFormatKinds.has(f.kind)) ?? forTimeFormat;
    notes = `${WOD_FORMAT_RATIONALE[chosenFormat.kind]}${effortNote} Ritmo: ${energy.paceCue}.${wodRampNote}${wodLoadNote}`;
    if (kindOut) kindOut.kind = chosenFormat.kind;
  }

  const picks: Movement[] = [];
  const usedIds = new Set(recentIds);

  function pickFrom(domainPool: Movement[], preferredId?: string, preferChance = 0): void {
    // Bloquea los cuasi-sinonimos de lo ya elegido (box jump + box jump over, dos dominadas...).
    const blocked = wodSynonymBlockedIds(picks.map((p) => p.id));
    const isFree = (m: Movement) => !picks.some((p) => p.id === m.id) && !blocked.has(m.id);
    const remaining = domainPool.filter(isFree);
    const fallback = pool.filter(isFree);
    const candidates = remaining.length > 0 ? remaining : fallback;
    // Sin preferencia explícita (objetivo de fuerza/potencia), se sesga hacia la pareja que mejor
    // encaja con lo ya elegido (ver `WOD_PAIR_AFFINITY`) — probabilidad moderada, no obligación.
    let pid = preferredId;
    let pc = preferChance;
    if (!pid && picks.length > 0) {
      const aff = bestAffinityPartner(
        picks.map((p) => p.id),
        candidates,
      );
      if (aff) {
        pid = aff;
        pc = 0.5;
      }
    }
    const pick = pid ? pickVariedWithPreference(candidates, usedIds, pid, pc) : pickVaried(candidates, usedIds);
    if (pick) {
      picks.push(pick);
      usedIds.add(pick.id);
    }
  }

  if (isSharedLadder) {
    // Pareja clasica barra + gimnastico (Fran = thruster+pull-up, Diane = deadlift+HSPU, Elizabeth =
    // clean+dip; "Climb the Ladder" sigue el mismo patron en su version ascendente) — nunca dos
    // movimientos con carga ni dos gimnasticos en este formato en concreto.
    // Y los dos se cuentan en repeticiones: una escalera "21-15-9" no vale para un acarreo o un remo.
    pickFrom(preferRepBased(weightedPool), wodLiftPref.movementId, wodLiftPref.preferChance);
    pickFrom(preferRepBased(gymnasticsPool));
  } else if (leadDomain === 'weighted' || leadDomain === 'gymnastics') {
    // Dominio planificado para hoy: manda en los movimientos no monoestructurales (2 de 3), el otro
    // dominio entra solo si sobran huecos (chipper de 5).
    const leadPool = leadDomain === 'weighted' ? weightedPool : gymnasticsPool;
    const otherPool = leadDomain === 'weighted' ? gymnasticsPool : weightedPool;
    const pickDomain = (p: Movement[]) =>
      p === weightedPool ? pickFrom(p, wodLiftPref.movementId, wodLiftPref.preferChance) : pickFrom(p);
    pickDomain(leadPool);
    for (let i = 0; i < monoTarget && picks.length < movementCount; i++) pickFrom(monoPool);
    let leadFill = 0;
    while (picks.length < movementCount) {
      const before = picks.length;
      pickDomain(leadFill % 2 === 0 ? leadPool : otherPool);
      if (picks.length === before) break;
      leadFill++;
    }
  } else {
    pickFrom(gymnasticsPool);
    for (let i = 0; i < monoTarget && picks.length < movementCount; i++) pickFrom(monoPool);
    // Indice de relleno propio en vez de reusar `picks.length` contra `domainCycle`: con
    // monoTarget=1 (el caso normal) picks.length ya vale 2 al llegar aqui, asi que
    // `domainCycle[picks.length % 3]` caia siempre en monoPool (indice 2) y el dominio "con carga"
    // (indice 0) nunca se alcanzaba en un WOD de 3 movimientos — la trifecta de verdad nunca se
    // completaba pese a que el comentario de arriba diga que si. Un contador que arranca en 0 aqui
    // sí cicla de verdad por los 3 dominios.
    let fillIndex = 0;
    while (picks.length < movementCount) {
      const domain = domainCycle[fillIndex % domainCycle.length];
      const before = picks.length;
      if (domain === weightedPool) pickFrom(domain, wodLiftPref.movementId, wodLiftPref.preferChance);
      else pickFrom(domain);
      // `pickFrom` ya cae al pool entero (`pool.filter(isFree)`) cuando su dominio se queda corto, asi
      // que si aun asi no metio nada es que el pool entero esta agotado (todo excluido por patron
      // evitado/fatigado o bloqueado como cuasi-sinonimo de lo ya elegido) — reintentar con otro
      // dominio no lo arregla, siempre falla igual. Sin este corte el bucle giraba para siempre
      // (cuelga la pestaña entera): mejor un WOD con menos movimientos de los pedidos que congelar la app.
      if (picks.length === before) break;
      fillIndex++;
    }
  }

  // Si las dos monoestructurales elegidas son máquinas de cardio (remo, bici, ski erg), se sienten
  // como el mismo estímulo — de pie/sentado empujando con brazos y piernas — más que variedad de
  // verdad. Se cambia la segunda por una alternativa sin máquina (carrera, comba, lanzadera) que siga
  // libre dentro del `monoPool` ya filtrado (respeta molestias/solape con el accesorio de hoy); si no
  // hay ninguna (p.ej. una molestia de impacto ya las descarta todas y solo quedan máquinas), se deja
  // como está — mejor eso que forzar la búsqueda fuera del pool filtrado y perder esas protecciones.
  const machinePicks = picks.filter((p) => CARDIO_MACHINE_IDS.has(p.id));
  if (machinePicks.length >= 2) {
    const toReplace = machinePicks[1];
    const blockedForSwap = wodSynonymBlockedIds(picks.filter((p) => p !== toReplace).map((p) => p.id));
    const isSwapCandidate = (m: Movement) => !CARDIO_MACHINE_IDS.has(m.id) && !picks.some((p) => p.id === m.id) && !blockedForSwap.has(m.id);
    const alt = monoPool.find((m) => isSwapCandidate(m) && !usedIds.has(m.id)) ?? monoPool.find(isSwapCandidate);
    if (alt) picks[picks.indexOf(toReplace)] = alt;
  }

  const ladderSchemes = chosenFormat.kind === 'ascendingLadder' ? ASCENDING_LADDER_SCHEMES : DESCENDING_LADDER_SCHEMES;
  const ladderReps = isSharedLadder ? ladderSchemes[Math.floor(rng() * ladderSchemes.length)] : null;
  const format = ladderReps ? `${ladderReps} — ${chosenFormat.label}` : chosenFormat.label;

  // Objetivo orientativo del WOD (tiempo / rondas / reps) — ver `wodTargets.ts`. Se añade a la nota
  // y se guarda estructurado en cada entrada para poder juzgar el resultado al completar la sesión.
  const wodTarget = estimateTarget({
    kind: chosenFormat.kind,
    entries: picks.map((m) => ({ movementId: m.id, reps: ladderReps ?? WOD_PRESCRIPTION[m.id] ?? '12-15' })),
    timeDomain,
    ladderScheme: ladderReps,
  });
  const loads = picks.map((m) => wodMovementLoadKg(m, prs, bodyweightKg, loadFactor));
  // Si algún movimiento lleva carga derivada del PESO CORPORAL (no de un PR), avísalo: es una guía, no un absoluto.
  const usesBwLoad = picks.some((m, i) => loads[i] != null && !WOD_BARBELL_LOAD_PERCENT[m.id]);
  const bwLoadNote = usesBwLoad
    ? ' Las cargas de barra/mancuerna/kettlebell son una guía a tu peso corporal — ajústalas a lo que te deje ciclar sin fallar.'
    : '';
  // Solo se anuncia el foco si de verdad se cumplio (un pool corto por dolor/patrones excluidos puede
  // impedir el segundo movimiento del dominio que manda).
  const leadHonored = leadDomain !== null && picks.filter((m) => getWodDomain(m.id) === leadDomain).length >= 2;
  const leadNote = leadDomain && leadHonored ? ` Foco de la semana: ${WOD_LEAD_LABEL[leadDomain]}.` : '';
  const overlapNote =
    overlapAvoided && softAvoidPatterns && picks.every((m) => !softAvoidPatterns.has(m.pattern))
      ? ' El WOD esquiva el patrón que ya carga tu accesorio de hoy, para no acumular el mismo tirón/empuje/pierna en dos bloques.'
      : '';
  // Los mismos textos van tambien al resumen "por que tu sesion es asi hoy" (ver `collectReasons`).
  if (kindOut?.reasons) kindOut.reasons.push(...collectReasons(leadNote, overlapNote));
  const notesWithTarget = `${notes}${leadNote}${overlapNote}${bwLoadNote}${wodTarget ? ` ${wodTarget.note}` : ''}`;
  const targetField = wodTargetField(wodTarget);

  return picks.map((m, i) => ({
    block: 'wod',
    movementId: m.id,
    reps: ladderReps ?? WOD_PRESCRIPTION[m.id] ?? '12-15',
    loadKg: loads[i],
    format,
    title,
    notes: notesWithTarget,
    wodTarget: targetField,
  }));
}

/** Elige un movimiento para un rol de accesorio, evitando dolor y lo ya usado; null si el pool se agota. */
function pickAccessoryRoleMovement(
  role: AccessoryRole,
  used: Set<string>,
  avoidedPatterns: Set<MovementPattern>,
  /** Lo que ya está en la fuerza de hoy: no sale ni aunque no quede otra cosa. */
  blocked: Set<string>,
): Movement | null {
  const pool = filterAvoidingPain(
    (ACCESSORY_ROLE_POOL[role] ?? []).map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)).filter((m) => !blocked.has(m.id)),
    avoidedPatterns,
  );
  return pickVaried(pool, used) ?? null;
}

/**
 * Bloque de accesorio como 1-2 superseries "principal + contraste" (patron del dia 4 de Mayhem
 * Burgener), elegidas para complementar el levantamiento principal de hoy y sesgadas por el patron
 * de fuerza peor situado en `computeWeakPoints`. Reps y carga siguen la onda del meso
 * (`ACCESSORY_WEEK_SCHEME`). Cada superserie sale con su propio `format` para que la tarjeta la
 * agrupe aparte; si el pool se agota, cae a 2 movimientos sueltos como antes.
 */
function buildAccessoryBlock(
  strengthPattern: MovementPattern,
  recentIds: Set<string>,
  avoidedPatterns: Set<MovementPattern>,
  dose: DayDose,
  week: 1 | 2 | 3 | 4,
  history: SessionHistoryEntry[],
  /** Familia a complementar según lo que MENOS trabajó la semana (ver `leastTrainedFamily`). Si se
   *  pasa, el plan de superseries se elige por ella en vez de por el patrón de fuerza de hoy. */
  complementFamily?: StrengthFamily,
  /** Tope de superseries — se baja a 1 los días que además llevan el remate de brazos. */
  maxSupersets = 2,
  /** Movimiento bloqueado por rol, decidido al planificar la semana (ver `planWeekLocks`). Un rol sin
   *  entrada aquí, o cuyo movimiento ya no es válido hoy (patrón evitado por dolor), se decide normal. */
  lockedByRole?: Partial<Record<AccessoryRole, string>>,
  /** Datos para sugerir la carga de los accesorios con peso (ver `suggestAccessoryLoadKg`); sin ellos el bloque solo prescribe series y reps. */
  loadCtx?: Pick<AccessoryLoadContext, 'prs' | 'bodyweightKg' | 'loadFactor'>,
  /** Agujetas de hoy por rol (1 = leves, 2 = fuertes), de la tarjeta de la mañana (ver `soreRoleLevels`). Leves: una serie menos en ese rol. Fuertes: el rol se cambia por otro sin agujetas (y si no hay, una serie menos). */
  soreByRole?: Partial<Record<AccessoryRole, 1 | 2>>,
  /** Rol que refuerza el diagnostico del atleta hoy (ver programmingEmphasis.ts): se pone como principal de la primera superserie si no esta ya. */
  emphasisRole?: AccessoryRole,
  /** Ejercicios de la fuerza de hoy y sus variantes (ver `withSameExercise`). */
  blocked: Set<string> = new Set(),
): SessionBlockResult[] {
  // 3 series es el base; la dosis del dia lo mueve entre 2 y 4.
  const accSets = Math.min(4, Math.max(2, Math.round(3 * dose.strengthSets)));
  const family = complementFamily ?? strengthFamilyOf(strengthPattern);
  const scheme = ACCESSORY_WEEK_SCHEME[week];
  // 2 superseries de normal; en un dia suave (dosis baja) solo 1; y nunca mas que `maxSupersets`.
  const supersetCount = Math.min(maxSupersets, dose.strengthSets < 0.9 ? 1 : 2);

  const plan: AccessorySupersetPlan[] = ACCESSORY_SUPERSET_PLAN[family]
    .slice(0, supersetCount)
    .map((p) => ({ ...p, roles: [...p.roles] as [AccessoryRole, AccessoryRole] }));

  // Sesgo de punto debil: si un patron de fuerza esta "a trabajar" y su rol no entra ya en el plan
  // de hoy, se fuerza como principal de la primera superserie (no siempre, es un ajuste fino).
  const weakKey = computeWeakPoints(history).find((w) => w.status === 'a-trabajar' && WEAK_POINT_ACCESSORY_ROLE[w.key])?.key;
  const weakRole = weakKey ? WEAK_POINT_ACCESSORY_ROLE[weakKey] : undefined;
  if (weakRole && !plan.some((p) => p.roles.includes(weakRole)) && rng() < 0.6) {
    plan[0] = {
      roles: [weakRole, plan[0].roles[1]],
      label: `${plan[0].label} · énfasis punto débil`,
      rationale: 'Rol reforzado hoy: este patrón va flojo en tu historial de PRs.',
    };
  }

  if (emphasisRole && !plan.some((p) => p.roles.includes(emphasisRole))) {
    plan[0] = {
      roles: [emphasisRole, plan[0].roles[1]],
      label: `${plan[0].label} · énfasis de tu perfil`,
      rationale: 'Reforzado por tu perfil: es el patrón con más margen en tu perfil de atleta.',
    };
  }

  // Un rol con agujetas fuertes, o cuyo pool ENTERO cae bajo un aviso de molestia (con la rodilla mal: pierna unilateral y salto),
  // se SUSTITUYE por otro rol que no cargue esa zona y que no esté ya en el plan de hoy — en vez de quitarse y dejar el bloque cojo.
  const sore: Partial<Record<AccessoryRole, 1 | 2>> = { ...(soreByRole ?? {}) };
  if (avoidedPatterns.size > 0) {
    for (const role of Object.keys(ACCESSORY_ROLE_POOL) as AccessoryRole[]) {
      const valid = filterAvoidingPain(
        ACCESSORY_ROLE_POOL[role].map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)),
        avoidedPatterns,
      );
      if (valid.length === 0) sore[role] = 2;
    }
  }
  if (Object.keys(sore).length > 0) {
    const inPlan = new Set(plan.flatMap((p) => p.roles));
    for (const p of plan) {
      let changed = false;
      const roles = p.roles.map((r) => {
        if (sore[r] !== 2) return r;
        const alt = ACCESSORY_SORE_FALLBACK_ORDER.find((x) => !sore[x] && !inPlan.has(x));
        if (!alt) return r;
        inPlan.add(alt);
        changed = true;
        return alt;
      }) as [AccessoryRole, AccessoryRole];
      if (changed) {
        p.roles = roles;
        p.label = `${ACCESSORY_ROLE_LABEL[roles[0]]} + ${ACCESSORY_ROLE_LABEL[roles[1]].toLowerCase()}`;
        p.rationale = 'Hoy se cambia el trabajo por otro que no cargue la zona con agujetas o molestia.';
      }
    }
  }

  const used = new Set(recentIds);
  const out: SessionBlockResult[] = [];
  plan.forEach((p, i) => {
    const members: { movement: Movement; role: AccessoryRole }[] = [];
    for (const role of p.roles) {
      const lockedId = lockedByRole?.[role];
      const lockedMovement = lockedId ? getMovementById(lockedId) : undefined;
      const pick =
        lockedMovement && !avoidsMovement(avoidedPatterns, lockedMovement) && !blocked.has(lockedMovement.id)
          ? lockedMovement
          : pickAccessoryRoleMovement(role, used, avoidedPatterns, blocked);
      if (pick) {
        used.add(pick.id);
        members.push({ movement: pick, role });
      }
    }
    if (members.length === 0) return;
    const format = `Superserie ${String.fromCharCode(65 + i)}`;
    // Carga sugerida de los que llevan peso (PR de fuerza / peso corporal); undefined para peso corporal.
    const loads = members.map(({ movement: m }) =>
      loadCtx ? suggestAccessoryLoadKg(m.id, { ...loadCtx, week, doseLoad: dose.strengthLoad }) : undefined,
    );
    const loadNote = loads.some((l) => l !== undefined)
      ? ' Carga sugerida orientativa desde tus PRs: ajústala a que las últimas repeticiones te dejen la reserva indicada.'
      : '';
    const notes = `${p.label}. ${p.rationale} ${scheme.note} Alterna ambos movimientos con el mínimo descanso; descansa al completar la pareja.${loadNote}`;
    members.forEach(({ movement: m, role }, k) => {
      // Un rol con agujetas (leves, o fuertes sin alternativa) sale con una serie menos, sin bajar de 2.
      const sets = sore[role] ? Math.max(2, accSets - 1) : accSets;
      out.push({ block: 'accessory', movementId: m.id, sets, reps: scheme.reps, loadKg: loads[k], format, notes, accessoryRole: role });
    });
  });

  if (out.length === 0) {
    // Pool agotado por dolor/variedad: 2 movimientos sueltos, mejor eso que un bloque vacio.
    const fallback = pickManyVaried(getMovementsByBlock('accessory').filter((m) => !blocked.has(m.id)), 2, recentIds);
    return fallback.map((m) => ({
      block: 'accessory',
      movementId: m.id,
      sets: accSets,
      reps: scheme.reps,
      format: 'Accesorio',
      notes: scheme.note,
    }));
  }
  return out;
}

/**
 * Core en formato INTERVALO (Tabata 20/10): 4 o 6 rondas de 20 s de trabajo y 10 s de descanso
 * alternando 2 ejercicios de tronco. Patrón muy recurrente en el banco de core de
 * `docs/importar-coach-ia.md` (Ball Slams, Hollow Rock, Plank Hold, Russian Twists…). Alterna con el
 * circuito de reps de `buildCoreCircuitBlock`.
 */
function buildCoreIntervalBlock(recentIds: Set<string>, avoidedPatterns: Set<MovementPattern>, blocked: Set<string>): SessionBlockResult[] {
  const pool = filterAvoidingPain(
    CORE_INTERVAL_IDS.map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)).filter((m) => !blocked.has(m.id)),
    avoidedPatterns,
  );
  const picks = pickManyVaried(pool, 2, recentIds);
  if (picks.length < 2) return [];
  const rounds = rng() < 0.5 ? 6 : 4;
  const notes = `Core en intervalo (Tabata 20/10): ${rounds} rondas de 20 s de trabajo y 10 s de descanso, alternando los dos ejercicios. Calidad de posición sobre número de repeticiones.`;
  return picks.map((movement) => ({
    block: 'accessory',
    movementId: movement.id,
    sets: rounds,
    reps: '20 s',
    format: `Core · Tabata 20/10 · ${rounds} rondas`,
    notes,
  }));
}

/**
 * Circuito de core de 3 ejercicios / 3 rondas. Rota entre anti-extensión, anti-rotación, flexión y
 * carry; el orden de prioridad depende del patron de fuerza del dia (dia de pierna -> mas
 * anti-extensión y carry; dia de empuje/oly -> mas anti-rotación y flexión).
 */
function buildCoreCircuitBlock(
  strengthPattern: MovementPattern,
  recentIds: Set<string>,
  avoidedPatterns: Set<MovementPattern>,
  notesOverride?: string,
  blocked: Set<string> = new Set(),
): SessionBlockResult[] {
  const family = strengthFamilyOf(strengthPattern);
  const order = CORE_PRIORITY_BY_FAMILY[family];
  // Las 2 primeras categorias por prioridad del dia + 1 rotatoria de las restantes.
  const rest = order.slice(2);
  const categories: CoreCategory[] = [order[0], order[1], rest[Math.floor(rng() * rest.length)]];

  const used = new Set(recentIds);
  const picks: { movement: Movement; category: CoreCategory }[] = [];
  // Si una categoría se queda sin nada (molestia, o ya está en la fuerza de hoy), entra otra de las que faltaban.
  for (const category of [...categories, ...order.filter((x) => !categories.includes(x))]) {
    if (picks.length === categories.length) break;
    const pool = filterAvoidingPain(
      CORE_POOL[category].map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)).filter((m) => !blocked.has(m.id)),
      avoidedPatterns,
    );
    const pick = pickVaried(pool, used);
    if (pick) {
      used.add(pick.id);
      picks.push({ movement: pick, category });
    }
  }
  if (picks.length === 0) return [];

  const notes =
    notesOverride ??
    (family === 'lower'
      ? 'Circuito de core para tolerar carga axial tras el trabajo de pierna de hoy — 3 rondas, poco descanso entre ejercicios.'
      : 'Circuito de core de anti-rotación y control tras el trabajo de empuje/oly de hoy — 3 rondas, poco descanso entre ejercicios.');
  return picks.map(({ movement, category }) => ({
    block: 'accessory',
    movementId: movement.id,
    sets: 3,
    reps: CORE_REPS[category],
    format: 'Core · 3 rondas',
    notes,
  }));
}

/**
 * Bloque de core del día: alterna deterministamente (semilla del día) entre el circuito de reps y el
 * formato en intervalo Tabata 20/10 — ver `buildCoreCircuitBlock` / `buildCoreIntervalBlock`. Si el
 * formato en intervalo se queda sin pool suficiente, cae al circuito.
 */
function buildCoreBlock(
  strengthPattern: MovementPattern,
  recentIds: Set<string>,
  avoidedPatterns: Set<MovementPattern>,
  /** Texto propio del circuito (un dia sin fuerza no puede decir "tras el trabajo de empuje/oly de hoy"). */
  circuitNotes?: string,
  blocked: Set<string> = new Set(),
): SessionBlockResult[] {
  if (rng() < 0.4) {
    const interval = buildCoreIntervalBlock(recentIds, avoidedPatterns, blocked);
    if (interval.length > 0) return interval;
  }
  return buildCoreCircuitBlock(strengthPattern, recentIds, avoidedPatterns, circuitNotes, blocked);
}

/**
 * Sesiones de gimnasticos (registradas, con un movimiento del arbol) que valen para subir un
 * escalon. Calibrado para ~2 dias de skill por semana (ver `SKILL_DAY_INDICES`): 6 ≈ 3 semanas de
 * trabajo real por escalon si el atleta no falta.
 */
const SKILL_SESSIONS_PER_RUNG = 6;

/**
 * En que dias de entreno de la semana (por `trainingDayIndex`) se programa el bloque de skill —
 * 3 por microciclo (foco de handstand walk y muscle-up, ver `engine/skillFocus.ts`: 2 + 1 una semana y
 * 1 + 2 la siguiente), lo mas espaciados que permite el calendario. El resto de dias no llevan skill:
 * se entrena una progresion, no se toca a diario.
 */
const SKILL_DAY_INDICES: Record<3 | 4 | 5 | 6, readonly number[]> = {
  3: [0, 1, 2],
  4: [0, 2, 3],
  // Con 5 días: lunes, jueves y viernes (el jueves siempre lleva skill).
  5: [0, 3, 4],
  6: [1, 3, 5],
};

/**
 * El hueco (0-2) de ese día dentro de la semana de skill. Con 6 días el jueves es de recuperación y solo lleva técnica ligera, así que se queda
 * con la habilidad que ese segundo hueco no es: la que sale dos veces, para que las dos tengan al menos un día completo.
 */
const skillSlotOf = (n: 3 | 4 | 5 | 6, trainingDayIndex: number): number => {
  const slot = SKILL_DAY_INDICES[n].indexOf(trainingDayIndex);
  return n === 6 && slot < 2 ? 1 - slot : slot;
};

/**
 * Días de entreno (por `trainingDayIndex`) que llevan el BLOQUE DE ACCESORIOS — 2 por microciclo,
 * en días de menor carga principal y separados del día 0 (que ya abre con benchmark). El resto de
 * días no llevan accesorios: el trabajo compuesto (fuerza + oly + WOD) ya cubre el estímulo. El
 * segundo día de la lista incluye además un remate de brazos cuando no hay día de recuperación
 * (calendarios de 3-5 días); en 6 días los brazos van en el día de recuperación activa.
 */
const ACCESSORY_DAY_INDICES: Record<3 | 4 | 5 | 6, readonly number[]> = {
  3: [1, 2],
  4: [1, 3],
  5: [2, 4],
  6: [2, 5],
};

/**
 * Días de entreno que llevan el CIRCUITO DE CORE — hasta 3 por microciclo y no consecutivos. Con
 * 3-4 días de entreno solo caben 2 no consecutivos. El día de recuperación (calendario de 6) nunca
 * entra. Puede coincidir con un día de skill o de accesorios: el core es corto y de bajo estímulo.
 */
const CORE_DAY_INDICES: Record<3 | 4 | 5 | 6, readonly number[]> = {
  3: [0, 2],
  4: [0, 2],
  5: [0, 2, 4],
  6: [0, 2, 4],
};

/** Superserie de brazos (bíceps + tríceps) para el día de recuperación activa / 2º día de accesorios. */
const ARMS_SUPERSETS: readonly [string, string][] = [
  ['bicep-curl', 'tricep-pushdown'],
  ['hammer-curl', 'overhead-triceps-extension'],
];

function buildArmsBlock(avoidedPatterns: Set<MovementPattern>): SessionBlockResult[] {
  const out: SessionBlockResult[] = [];
  ARMS_SUPERSETS.forEach((pair, i) => {
    const members = pair
      .map((id) => getMovementById(id))
      .filter((m): m is Movement => m !== undefined && !avoidedPatterns.has(m.pattern));
    if (members.length === 0) return;
    const notes = `Remate de brazos — ${
      i === 0 ? 'bíceps y tríceps básico' : 'segunda pasada, agarre neutro y extensión por encima de la cabeza'
    }. 3 series de 10-15: alterna los dos movimientos con poco descanso; carga cómoda, buscas bombeo y calidad, no fallo.`;
    for (const m of members) {
      out.push({ block: 'accessory', movementId: m.id, sets: 3, reps: '10-15', format: `Brazos ${String.fromCharCode(65 + i)}`, notes });
    }
  });
  return out;
}

/**
 * Micro-progresion DENTRO de un escalon — para que no se prescriba el mismo texto identico semana
 * tras semana. Sube por el mayor de: sesiones ya hechas en este escalon, y semanas transcurridas
 * (con tope 1 — el calendario solo, sin sesiones registradas, no llega a "casi listo para subir").
 * 0 -> volumen tecnico, 1 -> mas control/tempo, 2 -> estirar el rango antes de subir.
 */
const SKILL_RUNG_BLOCKS = [
  { reps: '4-5 series cortas', focus: 'Volumen técnico: series cortas y perfectas, descanso completo entre ellas.' },
  { reps: '3-4 series · más control', focus: 'Sube el tiempo bajo tensión: cada repetición más lenta y controlada que la semana pasada.' },
  { reps: '3 series · al filo del paso', focus: 'Estira el rango o la dificultad dentro de este paso — casi listo para el siguiente.' },
];

/**
 * Escalon efectivo de una progresion de gimnasticos. Antes solo miraba el calendario
 * (`tiempo transcurrido / plazo del objetivo`), en saltos de `1/nº escalones`, asi que un objetivo
 * largo mostraba el MISMO ejercicio en todas las sesiones durante muchas semanas. Ahora sube por el
 * mayor de tres: sesiones de gimnasticos ya registradas (competencia real, `SKILL_SESSIONS_PER_RUNG`
 * por escalon), calendario (suelo lento), y el nivel de partida declarado. `sessionsOnRung` alimenta
 * la micro-progresion dentro del escalon.
 */
function resolveSkillProgression(
  progression: SkillProgression,
  goal: Goal,
  history: SessionHistoryEntry[],
  date: Date,
  /** Cómo fue saliendo este árbol (ver `treeAdjustment`): lo que no salió no cuenta como práctica y las semanas limpias o fallidas suben o bajan el escalón. */
  results?: SkillResult[],
): { index: number; total: number; rungPhase: number; driver: 'tiempo' | 'sesiones' | 'nivel' } {
  const total = progression.steps.length;
  const treeIds = new Set<string>(progression.steps.map((s) => s.movementId));
  treeIds.add(progression.targetMovementId);
  const dateIso = toLocalIsoDate(date);
  const adjustment = treeAdjustment(results, goal.createdAt, dateIso);
  const sessionsDone = Math.max(
    0,
    history.filter((h) => h.date >= goal.createdAt && h.date <= dateIso && h.movementIds.some((id) => treeIds.has(id))).length - adjustment.failed,
  );

  const competenceFrac = sessionsDone / (total * SKILL_SESSIONS_PER_RUNG);
  const timeFrac = getGoalProgress(goal, history, date); // objetivos de skill: es progreso puramente temporal
  const levelFrac = Math.min(1, Math.max(0, goal.skillLevel ?? 0));
  const bestFrac = Math.max(competenceFrac, timeFrac, levelFrac);

  const { index: calendarIndex } = skillProgressionStepAt(progression, bestFrac);
  const index = Math.min(total - 1, Math.max(0, calendarIndex + adjustment.offset));
  const driver =
    bestFrac === competenceFrac && competenceFrac >= timeFrac && competenceFrac >= levelFrac
      ? 'sesiones'
      : levelFrac === bestFrac && levelFrac > timeFrac
        ? 'nivel'
        : 'tiempo';

  // Micro-progresion dentro del escalon: sesiones ya hechas en el / semanas transcurridas (tope 1),
  // lo que sea mayor. Sin esto, previsualizando la semana con el historial vacio salia el mismo
  // texto identico todos los dias (lo que veia el usuario). Se estima ~2 semanas por escalon para
  // no contar dos veces el tiempo ya "gastado" en escalones anteriores.
  const sessionsOnRung = Math.max(0, sessionsDone - index * SKILL_SESSIONS_PER_RUNG);
  const weeksSinceStart = Math.max(0, (date.getTime() - new Date(`${goal.createdAt}T00:00:00`).getTime()) / (7 * 86400000));
  const weeksOnRung = weeksSinceStart - index * 2;
  const rungPhase = Math.min(
    SKILL_RUNG_BLOCKS.length - 1,
    Math.max(Math.floor(sessionsOnRung / 4), Math.min(1, Math.floor(Math.max(0, weeksOnRung)))),
  );
  return { index, total, rungPhase, driver };
}

/** Factor de la vuelta progresiva por debajo del cual el skill de peso corporal sigue evitando el patron (ver `generateDailySession`). */
const SKILL_REINTRO_MIN_FACTOR = 0.8;

/** Objetivos de gimnasticos que ya cubre el foco de skill (handstand walk y muscle-up): no lo desplazan. */

function buildSkillBlock(
  history: SessionHistoryEntry[],
  goals: Goal[],
  avoidedPatterns: Set<MovementPattern>,
  date: Date = new Date(),
  /** Foco de skill: el nivel guardado y el hueco (0-2) de hoy entre los 3 dias de skill de la semana. Sin el, la rotacion de siempre. */
  focus?: { settings: SkillFocusSettings | undefined; slot: number; thursday?: boolean },
): SessionBlockResult[] {
  const candidates = filterAvoidingPain(getMovementsByBlock('skill'), avoidedPatterns);

  // Objetivo de gimnasticos con arbol de progresion: se programa el escalon efectivo (competencia +
  // calendario + nivel de partida, ver `resolveSkillProgression`), y se ROTA que sale hoy — casi
  // siempre el escalon actual, a veces el anterior para reforzar la base, y de vez en cuando un
  // toque del siguiente cuando ya se lleva rodaje. Dentro del escalon, la prescripcion tambien
  // progresa (`SKILL_RUNG_BLOCKS`).
  const progressionGoal = pickPriorityGoal(goals, (g) => g.type === 'mejorar-gimnasticos' && Boolean(g.movementId));

  // Foco de skill: handstand walk y muscle-up con su escalera propia (2 + 1 dias una semana, 1 + 2 la siguiente). Solo lo desplaza un objetivo
  // de gimnasticos explicito de OTRA habilidad; si hoy toca un patron con molestia en ambas, sigue la rotacion de siempre.
  // Los jueves son siempre de handstand walk o muscle-up, haya el objetivo que haya.
  if (focus && (focus.thursday || !progressionGoal?.movementId || SKILL_FOCUS_TARGETS.has(progressionGoal.movementId))) {
    const entries = buildSkillFocusEntries(focus.settings, toLocalIsoDate(date), focus.slot, (id) => {
      const m = getMovementById(id);
      return Boolean(m) && avoidsMovement(avoidedPatterns, m!);
    });
    if (entries) return entries;
  }
  if (progressionGoal?.movementId) {
    const progression = getSkillProgressionFor(progressionGoal.movementId);
    if (progression) {
      const { index, total, rungPhase, driver } = resolveSkillProgression(progression, progressionGoal, history, date, focus?.settings?.results?.[progression.targetMovementId]);
      const steps = progression.steps;
      const anchor = steps[index];
      const anchorMovement = getMovementById(anchor.movementId);

      // El escalon de hoy toca un patron con aviso de molestia -> cae a la rotacion normal de abajo.
      if (anchorMovement && !avoidsMovement(avoidedPatterns, anchorMovement)) {
        const rb = SKILL_RUNG_BLOCKS[rungPhase];
        const driverNote =
          driver === 'sesiones'
            ? ' Subes de paso por las sesiones de gimnásticos que ya llevas, no solo por el calendario.'
            : driver === 'nivel'
              ? ' Empezaste aquí por el nivel de partida que marcaste.'
              : '';

        // Junto al escalon actual (ancla, siempre presente) se intercala un paso vecino de forma
        // deterministica y ciclica, para tocar toda la escalera camino de la meta: feeder = afianzar
        // la base; reach = tantear el siguiente (cuando ya hay rodaje en el escalon o la meta esta
        // cerca); objetivo = intentos del movimiento final cuando quedan <= 2 escalones. Se descarta
        // el vecino que toque un patron con aviso de molestia.
        const rungsLeft = total - 1 - index;
        const nearTarget = rungsLeft <= 2;
        const feeder = index > 0 ? steps[index - 1] : null;
        const reach = index < total - 1 ? steps[index + 1] : null;
        type Comp = { role: 'feeder' | 'reach' | 'objetivo'; movementId: string; name: string };
        const nameOf = (id: string, fallback: string) => getMovementById(id)?.name ?? fallback;
        const rotation: Comp[] = [];
        if (feeder) rotation.push({ role: 'feeder', movementId: feeder.movementId, name: nameOf(feeder.movementId, 'el paso anterior') });
        if (reach && (rungPhase >= 1 || nearTarget)) {
          const isTarget = reach.movementId === progression.targetMovementId;
          rotation.push({
            role: isTarget ? 'objetivo' : 'reach',
            movementId: reach.movementId,
            name: nameOf(reach.movementId, 'el paso siguiente'),
          });
        }
        if (
          nearTarget &&
          reach?.movementId !== progression.targetMovementId &&
          anchor.movementId !== progression.targetMovementId
        ) {
          rotation.push({ role: 'objetivo', movementId: progression.targetMovementId, name: progression.targetName });
        }
        const usable = rotation.filter((c) => {
          const m = getMovementById(c.movementId);
          return Boolean(m) && !avoidsMovement(avoidedPatterns, m!);
        });

        const entries: SessionBlockResult[] = [
          {
            block: 'skill',
            movementId: anchor.movementId,
            sets: 4,
            reps: rb.reps,
            notes: `Progresión hacia ${progression.targetName} — paso ${index + 1} de ${total}: ${anchor.cue} ${rb.focus}${driverNote}`,
          },
        ];

        if (usable.length > 0) {
          // tick deterministico (dias desde el alta del objetivo): cicla parejo entre los dos dias
          // de skill de la semana y avanza semana a semana, sin RNG — misma sesion en todo dispositivo.
          const tick = Math.floor(
            Math.max(0, (date.getTime() - new Date(`${progressionGoal.createdAt}T00:00:00`).getTime()) / 86400000),
          );
          const comp = usable[tick % usable.length];
          const compNote =
            comp.role === 'feeder'
              ? `Complemento — un paso por debajo (${comp.name}) para afianzar el patrón base: ligero, calidad sobre cantidad.`
              : comp.role === 'objetivo'
                ? `Complemento — intentos técnicos de ${comp.name}, el movimiento objetivo: ya estás cerca, pruébalo fresco al principio y para antes del fallo.`
                : `Complemento — tanteo del paso siguiente (${comp.name}): 1-2 series técnicas, sin forzar.`;
          entries.push({ block: 'skill', movementId: comp.movementId, sets: 2, reps: 'técnica / calidad', notes: compNote });
        }

        return entries;
      }
    }
  }

  // Objetivo de gimnasticos con un drill suelto (sin arbol) o `subir-pr`: sesgo directo, como antes.
  const isSkillGoal = goals.some((g) => g.type === 'mejorar-gimnasticos' || g.type === 'subir-pr');
  const pref = isSkillGoal
    ? goalPreference(goals, (m) => skillMovements.some((s) => s.id === m.id), history)
    : { preferChance: 0, progress: 0, behindSchedule: false };

  if (pref.movementId) {
    const movement = pickVariedWithPreference(candidates, new Set(), pref.movementId, pref.preferChance);
    if (movement) {
      const notes =
        movement.id === pref.movementId
          ? 'Progresión directa hacia tu objetivo de gimnásticos.'
          : 'Rotación de habilidades gimnásticas para mantener variedad y evitar estancamiento.';
      return [{ block: 'skill', movementId: movement.id, sets: 4, reps: 'tecnica / tiempo', notes }];
    }
  }

  // Sin objetivo de gimnásticos: el coach elige. Sesga hacia lo que el atleta ESCALA en los WOD
  // (señal de debilidad) y va rotando entre esos; si no hay señal, rotación por menos usado.
  const recentIds = getRecentMovementIds(history);
  const skillIds = new Set(candidates.map((m) => m.id));
  const scaledFreq = new Map<string, number>();
  for (const h of history.slice(-16)) {
    if (h.rxOrScaled !== 'scaled') continue;
    for (const id of h.wodMovementIds ?? h.movementIds) {
      if (skillIds.has(id)) scaledFreq.set(id, (scaledFreq.get(id) ?? 0) + 1);
    }
  }
  const weakness = [...scaledFreq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id)
    .filter((id) => !recentIds.has(id));
  const movement = weakness.length > 0 ? getMovementById(weakness[0]) : pickLeastRecentlyUsed(candidates, history);
  if (!movement) return [];
  const notes =
    weakness.length > 0
      ? 'El coach prioriza esta habilidad: es de las que más escalas en los WOD. Trabájala fresca, técnica antes que volumen.'
      : 'Rotación de habilidades gimnásticas para mantener variedad y evitar estancamiento.';
  return [{ block: 'skill', movementId: movement.id, sets: 4, reps: 'tecnica / tiempo', notes }];
}

/**
 * Varia el calentamiento dia a dia en vez de repetir siempre las mismas 2-3 piezas: 2 generales
 * + 1 especifica del patron de hoy para "Para el WOD", y 2 especificas de oly para "Para Oly",
 * eligiendas con `pickManyVaried` (evita lo usado en sesiones recientes) sobre el pool ampliado
 * con rutinas reales de programacion de box.
 */
/** Pool minimo de piezas monoestructurales para "subir el pulso" al arrancar el especifico del WOD. */
const WARMUP_PULSE_IDS = ['row', 'air-bike', 'ski-erg', 'jumping-jacks'];

interface WodRampInfo {
  /** movementIds reales del WOD de hoy (sin benchmarks) — para hacer una rampa progresiva con ellos. */
  movementIds: string[];
  /** true si algun movimiento del WOD lleva carga: cambia el texto de la ultima ronda ("al peso" vs "al ritmo"). */
  weighted: boolean;
  /** Carga (kg) de cada movimiento del WOD que lleva peso, si se conoce (la del bloque o la que propone el coach en un WOD de tarjeta). */
  loads?: Record<string, number>;
}

/** Los movimientos del WOD (de un WOD real de tarjeta, de un benchmark o sueltos) y los kilos de los que llevan peso, para calentar con ellos. */
function wodRampOf(wodBlocks: SessionBlockResult[]): WodRampInfo {
  const movementIds: string[] = [];
  const loads: Record<string, number> = {};
  for (const b of wodBlocks) {
    const card = b.movementId.startsWith('benchmark:');
    let ids: string[];
    if (b.wodCatalogId) ids = realWodMovementIds(b.wodCatalogId) ?? [];
    else if (card) ids = benchmarkWorkouts.find((w) => w.id === b.movementId.slice('benchmark:'.length))?.movements ?? [];
    else ids = [b.movementId];
    for (const id of ids) {
      if (!movementIds.includes(id)) movementIds.push(id);
      const kg = b.benchmarkLoads?.[id] ?? (card ? undefined : b.loadKg);
      if (kg !== undefined && kg > 0) loads[id] = kg;
    }
  }
  return { movementIds, weighted: Object.keys(loads).length > 0 || wodBlocks.some((b) => (b.loadKg ?? 0) > 0), loads };
}

/** Lo que calienta por sí solo (el pulso del calentamiento ya lo cubre) o no se carga: no entra en la rampa del WOD. */
const RAMP_SKIP = new Set(['run', 'shuttle-run', 'row', 'air-bike', 'ski-erg']);

/**
 * Movimientos parecidos a cada movimiento del WOD (mismo estímulo, más ligeros o más simples) para la primera ronda del calentamiento:
 * así el calentamiento no repite lo del WOD y va variando. Si un movimiento no tiene lista propia, se usa la de su patrón.
 */
const WARMUP_ANALOGS: Record<string, string[]> = {
  thruster: ['kettlebell-goblet-squat', 'dumbbell-thruster'],
  'dumbbell-thruster': ['kettlebell-goblet-squat', 'dumbbell-push-jerk'],
  'wall-ball': ['kettlebell-goblet-squat', 'air-squat'],
  'shoulder-to-overhead': ['dumbbell-push-jerk', 'dumbbell-z-press'],
  'push-press': ['dumbbell-push-jerk', 'dumbbell-z-press'],
  'push-jerk': ['dumbbell-push-jerk', 'dumbbell-z-press'],
  'strict-press': ['dumbbell-z-press', 'pike-push-up'],
  'handstand-push-up': ['pike-push-up', 'box-pike-push-up'],
  'kipping-hspu': ['pike-push-up', 'box-pike-push-up'],
  'ring-dip': ['push-up', 'ring-support-hold'],
  'kettlebell-swing-russian': ['good-morning', 'band-pull-through'],
  'kettlebell-swing-american': ['good-morning', 'band-pull-through'],
  deadlift: ['dumbbell-deadlift', 'good-morning'],
  'sumo-deadlift-high-pull': ['dumbbell-deadlift', 'good-morning'],
  'toes-to-bar': ['hollow-rock', 'kipping-swing-drill'],
  'knees-to-elbow': ['hollow-rock', 'kipping-swing-drill'],
  'strict-pull-up': ['scapular-pull-up', 'jumping-pull-up'],
  'kipping-pull-up': ['kipping-swing-drill', 'scapular-pull-up'],
  'chest-to-bar-pull-up': ['kipping-swing-drill', 'scapular-pull-up'],
  'butterfly-pull-up': ['kipping-swing-drill', 'scapular-pull-up'],
  'bar-muscle-up': ['kipping-swing-drill', 'scapular-pull-up'],
  'ring-muscle-up': ['kipping-swing-drill', 'scapular-pull-up'],
  burpee: ['lateral-burpee', 'broad-jump'],
  'box-jump': ['broad-jump', 'jumping-lunge'],
  'box-jump-over': ['broad-jump', 'jumping-lunge'],
  'double-under': ['single-under'],
};
const WARMUP_ANALOGS_BY_PATTERN: Partial<Record<MovementPattern, string[]>> = {
  squat: ['air-squat', 'kettlebell-goblet-squat'],
  hinge: ['good-morning', 'dumbbell-deadlift'],
  horizontalPush: ['push-up'],
  verticalPush: ['dumbbell-z-press', 'pike-push-up'],
  horizontalPull: ['ring-row', 'band-pull-apart'],
  verticalPull: ['scapular-pull-up', 'jumping-pull-up'],
  olyLift: ['dumbbell-hang-clean', 'dumbbell-power-snatch'],
  lunge: ['reverse-lunge', 'step-up'],
  core: ['dead-bug', 'hollow-rock'],
  jump: ['broad-jump', 'jumping-lunge'],
};

/**
 * Etiqueta del calentamiento especifico segun el patron de fuerza de hoy. Las etiquetas del catalogo
 * son `especifico-squat` / `-hinge` / `-push` / `-oly`, no `especifico-<patron>` a secas: sin este mapa
 * un dia de press (horizontalPush / verticalPush) o de olimpico (olyLift) no encontraba ningun
 * calentamiento especifico y solo recibia el generico.
 */
export const WARMUP_TAG_BY_PATTERN: Partial<Record<MovementPattern, string>> = {
  squat: 'especifico-squat',
  lunge: 'especifico-squat',
  hinge: 'especifico-hinge',
  horizontalPush: 'especifico-push',
  verticalPush: 'especifico-push',
  olyLift: 'especifico-oly',
};

/**
 * Calentamiento por fases: (1) Activacion fija (hombro/escapula + gluteo/cadera), y (2) Especifico
 * del WOD. Cuando llegan los movimientos reales del WOD (`wodRamp`), el especifico deja de ser
 * estiramientos sueltos y pasa a ser una rampa progresiva con esos mismos movimientos, terminando en
 * una ronda al peso y ritmo del WOD. Sin esa info (mantenimiento, programas de fuerza) se mantiene el
 * comportamiento clasico. El calentamiento especifico de barra (Burgener + rampa de carga) YA NO va
 * aqui: se ancla al inicio del bloque de Oly, que se hace despues del WOD — ver `buildOlyBlock`.
 */
function buildWarmupBlock(
  strengthPattern: MovementPattern,
  recentIds: Set<string>,
  wodRamp?: WodRampInfo | null,
  /** Patrones que evitan los avisos de molestia activos: el calentamiento tampoco lleva saltos, comba ni carrera con la rodilla mal. */
  avoidedPatterns: Set<MovementPattern> = new Set(),
  /** Zonas con molestia activa o agujetas hoy: cada una suma una activación suave (prehab) tras la activación fija. */
  prehab: PrehabNeed[] = [],
): SessionBlockResult[] {
  const generalPool = filterAvoidingPain(
    getMovementsByBlock('warmup').filter((m) => m.tags.includes('general')),
    avoidedPatterns,
  );
  const generalPicks = pickManyVaried(generalPool, 2, recentIds);

  const toEntries = (movs: (Movement | undefined)[], subgroup: string, notes: string): SessionBlockResult[] =>
    movs.filter((m): m is Movement => Boolean(m)).map((m) => ({ block: 'warmup', movementId: m.id, subgroup, notes }));

  const activacion = toEntries(
    [getMovementById('crossover-symmetry'), getMovementById('hip-halo')],
    'Activación',
    'Ritual fijo antes de cada sesión: hombro/escápula (Crossover Symmetry) y glúteo/cadera (Hip Halo) activados, da igual lo que toque hoy.',
  );

  // Prehab: una activación suave por cada zona con molestia o agujetas (sin cargar la zona). Solo gasta el azar si hay algo que preparar.
  const prehabEntries: SessionBlockResult[] = [];
  const prehabUsed = new Set(recentIds);
  for (const need of prehab) {
    const pool = filterAvoidingPain(getMovementsByBlock('warmup').filter((m) => m.tags.includes(prehabTag(need.group))), avoidedPatterns);
    const pick = pickVaried(pool, prehabUsed);
    if (!pick) continue;
    prehabUsed.add(pick.id);
    prehabEntries.push({ block: 'warmup', movementId: pick.id, subgroup: `Prehab · ${PREHAB_GROUP_LABEL[need.group]}`, notes: prehabNote(need) });
  }

  // Los movimientos del WOD con los que se hace la rampa: los que llevan peso primero (así la última ronda lleva el peso del WOD), sin lo que ya cubre el pulso.
  const loads = wodRamp?.loads ?? {};
  const rampIds = (wodRamp?.movementIds ?? [])
    .filter((id, i, arr) => arr.indexOf(id) === i && Boolean(getMovementById(id)) && !RAMP_SKIP.has(id) && getMovementById(id)?.pattern !== 'monostructural')
    .sort((a, b) => Number(loads[b] !== undefined) - Number(loads[a] !== undefined))
    .slice(0, 3);

  let paraWod: SessionBlockResult[];
  if (rampIds.length > 0) {
    const pulse = pickVaried(
      filterAvoidingPain(
        WARMUP_PULSE_IDS.map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)),
        avoidedPatterns,
      ),
      new Set([...recentIds, ...rampIds]),
    );
    // Primera ronda: movimientos parecidos a los del WOD (mismo estímulo, más ligeros), distintos cada vez. Hasta 2, de los 2 primeros movimientos.
    const analogUsed = new Set<string>([...recentIds, ...rampIds]);
    const analogs: Movement[] = [];
    for (const id of rampIds.slice(0, 2)) {
      const m = getMovementById(id);
      const names = WARMUP_ANALOGS[id] ?? (m ? WARMUP_ANALOGS_BY_PATTERN[m.pattern] : undefined) ?? [];
      const pool = filterAvoidingPain(
        names.map((n) => getMovementById(n)).filter((x): x is Movement => Boolean(x) && !rampIds.includes((x as Movement).id) && !analogs.some((a) => a.id === (x as Movement).id)),
        avoidedPatterns,
      );
      const pick = pickVaried(pool, analogUsed);
      if (pick) {
        analogs.push(pick);
        analogUsed.add(pick.id);
      }
    }
    const weighted = rampIds.some((id) => loads[id] !== undefined);
    const steps = [
      ...(analogs.length > 0 ? ['los movimientos parecidos al WOD, ligeros'] : []),
      weighted ? 'los del WOD a ritmo de trabajo con peso medio' : 'los del WOD a ritmo de trabajo',
      weighted ? 'los del WOD con el peso del WOD, pocas repeticiones para llegar fresco' : 'los del WOD al ritmo del WOD, pocas repeticiones para llegar fresco',
    ];
    const notes = `Sube el pulso 2 min y haz ${steps.length} rondas seguidas: ${steps.map((s, i) => `${i + 1}ª, ${s}`).join('; ')}.`;
    const doseOf = (id: string): string => {
      const kg = loads[id];
      if (kg === undefined) return analogs.length > 0 ? '6 · 4' : '6 · 5 · 3';
      const mid = Math.max(roundToNearestPlate(kg * 0.6), 2.5);
      return analogs.length > 0 ? `5 a ${mid} kg · 3 a ${kg} kg` : `5 a ${Math.max(roundToNearestPlate(kg * 0.4), 2.5)} kg · 5 a ${mid} kg · 3 a ${kg} kg`;
    };
    paraWod = [
      ...(pulse ? [{ block: 'warmup' as const, movementId: pulse.id, subgroup: 'Específico del WOD', notes, reps: '2 min' }] : []),
      ...analogs.map((m) => ({ block: 'warmup' as const, movementId: m.id, subgroup: 'Específico del WOD', notes, reps: '8 ligeras' })),
      ...rampIds.map((id) => ({ block: 'warmup' as const, movementId: id, subgroup: 'Específico del WOD', notes, reps: doseOf(id) })),
    ];
  } else {
    const specificTag = WARMUP_TAG_BY_PATTERN[strengthPattern] ?? `especifico-${strengthPattern}`;
    const specificPool = filterAvoidingPain(
      getMovementsByBlock('warmup').filter((m) => m.tags.includes(specificTag)),
      avoidedPatterns,
    );
    const specificPick = pickVaried(specificPool, new Set([...recentIds, ...generalPicks.map((m) => m.id)]));
    paraWod = toEntries(
      specificPick ? [...generalPicks, specificPick] : generalPicks,
      'Específico del WOD',
      'Activa el patrón de movimiento de hoy antes de cargar peso.',
    );
  }

  return [...activacion, ...prehabEntries, ...paraWod];
}

/**
 * Calentamiento de un día de la temporada, en dos partes: el general al principio (activación y patrón de hoy) y el del WOD aparte, justo
 * antes de él (pulso, movimientos parecidos y los del WOD hasta su peso). Sin movimientos con los que hacer la rampa solo queda el general.
 */
function buildSeasonWarmup(
  strengthPattern: MovementPattern,
  recentIds: Set<string>,
  wodRamp: WodRampInfo | null,
  avoidedPatterns: Set<MovementPattern>,
  prehab: PrehabNeed[],
): { warmupBlock: SessionBlockResult[]; wodWarmup: SessionBlockResult[] } {
  const warmupBlock = buildWarmupBlock(strengthPattern, recentIds, null, avoidedPatterns, prehab).map((b) =>
    b.subgroup === 'Específico del WOD' ? { ...b, subgroup: 'General', notes: 'Sube temperatura y activa el patrón de hoy antes de la gimnasia y la barra.' } : b,
  );
  // Solo la rampa de verdad lleva dosis; sin ella lo «específico» sería otro general.
  const wodWarmup = buildWarmupBlock(strengthPattern, recentIds, wodRamp, avoidedPatterns)
    .filter((b) => b.subgroup === 'Específico del WOD' && b.reps !== undefined)
    .map((b) => ({ ...b, subgroup: WOD_WARMUP_SUBGROUP }));
  // Un WOD solo de cardio no tiene rampa de movimientos: se sube el pulso en lo mismo que va a tocar.
  const cardio = wodRamp?.movementIds.find((id) => getMovementById(id)?.pattern === 'monostructural');
  if (wodWarmup.length === 0 && cardio) {
    wodWarmup.push({
      block: 'warmup',
      movementId: cardio,
      subgroup: WOD_WARMUP_SUBGROUP,
      reps: '4 min de suave a ritmo de WOD',
      notes: 'Vienes parado de la fuerza: sube el pulso poco a poco y acaba con dos aceleraciones de 15 s.',
    });
  }
  return { warmupBlock, wodWarmup };
}

/**
 * Prep de barra Burgener (arranque o envion) para los dias de olimpico de un programa de fuerza
 * (haltero / mayhem): `buildWarmupBlock` solo cubre el patron general, asi que en un dia de snatch o
 * clean se antepone la secuencia Burgener real con PVC — down&up, codos altos, muscle snatch, snatch
 * lands a 3 alturas, hang power. Devuelve [] si el dia no lleva ningun levantamiento olimpico
 * (dia de sentadilla o peso muerto puro).
 */
function burgenerBarbellPrep(lifts: { movementId: string; block: string }[]): SessionBlockResult[] {
  const olyIds = lifts.filter((l) => l.block === 'oly').map((l) => l.movementId);
  const hasSnatch = olyIds.some((id) => id.includes('snatch'));
  const hasClean = olyIds.some((id) => id.includes('clean') || id.includes('jerk'));
  const primerId = hasSnatch ? 'burgener-warmup-snatch' : hasClean ? 'burgener-warmup-clean' : null;
  if (!primerId) return [];
  return [
    {
      block: 'warmup',
      movementId: primerId,
      subgroup: 'Calentamiento de barra',
      reps: 'PVC · 3-5 reps/posición',
      notes: 'Antes de cargar la barra: la secuencia Burgener completa con PVC o barra vacía — posiciones y velocidad de codos, no carga.',
    },
    { block: 'warmup', movementId: 'barbell-warmup-complex', subgroup: 'Calentamiento de barra', reps: '2-3 rondas' },
  ];
}

/**
 * Circuito de core (3 ejercicios / 3 rondas, ver `buildCoreBlock`) para cerrar un día de programa de
 * fuerza — haltero, Mayhem o los métodos de `resolveStrengthProgramDay`. Antes esos días eran solo
 * calentamiento + levantamientos + enfriamiento. Se salta los días de intento de 1RM real / MAX OUT
 * (`isMaxDay`): ese día el foco es el máximo, no un finisher.
 */
function strengthProgramCore(
  pattern: MovementPattern,
  history: SessionHistoryEntry[],
  painFlags: PainFlag[] | undefined,
  dateIso: string,
  isMaxDay: boolean,
): SessionBlockResult[] {
  if (isMaxDay) return [];
  return buildCoreBlock(pattern, getRecentMovementIds(history), getAvoidedPatterns(painFlags, dateIso));
}

/** Habilidades gimnasticas ligeras aptas para un dia de recuperacion (sin fatiga ni carga). */
const RECOVERY_SKILL_IDS = [
  'handstand-walk-progression',
  'l-sit-progression',
  'double-under-practice',
  'rope-climb-technique',
];

/**
 * Base fija del dia de recuperacion activa: bike erg continuo, interrumpido cada X metros por un
 * "corte" de bajo impacto — vuelve a la bici y repite hasta completar el total. Los 3 grupos de
 * corte no se mezclan entre si en la misma sesion (un corte de cardio + otro de carga cargada en el
 * mismo dia no tiene mucho sentido) — se elige un grupo entero y de ahi 1 o 2 movimientos.
 */
const RECOVERY_CUT_CARDIO_IDS = ['row', 'ski-erg'];
const RECOVERY_CUT_CARRY_IDS = [
  'farmers-carry',
  'sandbag-carry',
  'yoke-walk',
  'suitcase-carry',
  'sled-push',
  'sled-drag',
  'sled-row',
  'waiters-carry',
  'overhead-carry',
];
const RECOVERY_CUT_CORE_IDS = ['abmat-situp', 'v-up', 'l-sit', 'bear-crawl'];
const RECOVERY_CUT_GROUPS = [RECOVERY_CUT_CARDIO_IDS, RECOVERY_CUT_CARRY_IDS, RECOVERY_CUT_CORE_IDS];

/** Cuanto hacer de cada corte — fijo por movimiento, no depende de PRs (dia de recuperacion, sin carga real que calcular). */
const RECOVERY_CUT_REPS: Record<string, string> = {
  row: '500m',
  'ski-erg': '400m',
  'farmers-carry': '40m',
  'sandbag-carry': '40m',
  'yoke-walk': '30m',
  'suitcase-carry': '40m',
  'waiters-carry': '40m',
  'overhead-carry': '40m',
  'sled-push': '20m',
  'sled-drag': '20m',
  'sled-row': '20m',
  'abmat-situp': '15-20 reps',
  'v-up': '12-15 reps',
  'l-sit': '20-30 s',
  'bear-crawl': '20m',
};

/** Metros de bici entre corte y corte — varia de una sesion a otra, no siempre el mismo tramo. */
const RECOVERY_BIKE_CHECKPOINTS_M = [2000, 2200, 2500];

function buildRecoveryWodBlock(recentIds: Set<string>, avoidedPatterns: Set<MovementPattern>): SessionBlockResult[] {
  const bike = getMovementById('air-bike');
  if (!bike) return [];

  const group = RECOVERY_CUT_GROUPS[Math.floor(rng() * RECOVERY_CUT_GROUPS.length)];
  const cutPool = filterAvoidingPain(
    group.map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)),
    avoidedPatterns,
  );
  const cuts = pickManyVaried(cutPool, rng() < 0.5 ? 1 : 2, recentIds);
  if (cuts.length === 0) return [];

  const totalMinutes = 45;
  const checkpointMeters = RECOVERY_BIKE_CHECKPOINTS_M[Math.floor(rng() * RECOVERY_BIKE_CHECKPOINTS_M.length)];
  const cutLabel = cuts.map((m) => `${RECOVERY_CUT_REPS[m.id] ?? ''} ${m.name}`.trim()).join(' + ');
  const title = 'Recuperación activa';
  const format = `RPE 2 · ${totalMinutes} min total`;
  const sharedNote = 'No es un WOD puntuable: ritmo conversacional (RPE 2) en toda la pieza — el objetivo es circular sangre y acelerar la recuperación, no generar fatiga.';

  const bikeEntry: SessionBlockResult = {
    block: 'wod',
    movementId: bike.id,
    reps: `${totalMinutes} min total`,
    title,
    format,
    notes: `Cada ${checkpointMeters}m de bici, para y haz ${cutLabel}. Vuelve a la bici y repite hasta completar los ${totalMinutes} min — el último tramo se recorta si no da tiempo. ${sharedNote}`,
  };
  const cutEntries: SessionBlockResult[] = cuts.map((m) => ({
    block: 'wod',
    movementId: m.id,
    reps: RECOVERY_CUT_REPS[m.id] ?? '',
    title,
    format,
    notes: `El corte cada ${checkpointMeters}m de bici. ${sharedNote}`,
  }));

  return [bikeEntry, ...cutEntries];
}

function buildRecoverySkillBlock(recentIds: Set<string>, avoidedPatterns: Set<MovementPattern>): SessionBlockResult[] {
  const pool = filterAvoidingPain(
    RECOVERY_SKILL_IDS.map((id) => getMovementById(id)).filter((m): m is Movement => Boolean(m)),
    avoidedPatterns,
  );
  const movement = pickVaried(pool, recentIds) ?? pool[0];
  if (!movement) return [];

  return [
    {
      block: 'skill',
      movementId: movement.id,
      reps: '10 min',
      notes: 'Trabajo ligero de técnica en tu día de recuperación — sin buscar fatiga ni carga, solo calidad de movimiento.',
    },
  ];
}

/**
 * Fuera de macrociclo, la mayoria de los dias de entreno llevan un WOD de mantenimiento con
 * estimulo real (trifecta gimnastico/con carga/monoestructural, igual que en el macrociclo
 * completo pero sin periodizacion ni cargas basadas en PR); la recuperacion activa es la
 * excepcion deliberada — antes se generaba recuperacion todos los dias, lo cual no es una
 * progresion realista para semanas seguidas de espera antes del macrociclo.
 */
function isMaintenanceRecoveryDay(): boolean {
  return rng() < 0.25;
}

function buildMaintenanceWodBlock(
  recentIds: Set<string>,
  avoidedPatterns: Set<MovementPattern>,
  wodRampActive: boolean,
): SessionBlockResult[] {
  // Los levantamientos de barra/olimpico (ver WOD_BARBELL_LOAD_PERCENT) necesitan un PR para
  // calcular su carga — mantenimiento es deliberadamente "sin cargas basadas en PR ni
  // periodizacion" (ver comentario de buildMaintenanceStyleBlocks), asi que se excluyen aqui en vez
  // de mostrarlos sin ningun peso prescrito.
  const pool = filterAvoidingPain(getMovementsByBlock('wod'), avoidedPatterns).filter((m) => !(m.id in WOD_BARBELL_LOAD_PERCENT));
  const timeDomain = WOD_TIME_DOMAIN[2];

  const regularFormats: { label: string; kind: WodFormatKind }[] = [
    { label: `For Time (${timeDomain.rounds} rondas)`, kind: 'forTime' },
    { label: `AMRAP ${timeDomain.amrapMin} min`, kind: 'amrap' },
    { label: `EMOM ${timeDomain.emomMin} min (movimientos alternos)`, kind: 'emom' },
    { label: `Cada 3:00 x ${timeDomain.rounds} rondas`, kind: 'interval' },
    { label: 'Cada 3:00 hasta el fallo (+3 reps/ronda)', kind: 'risingInterval' },
    { label: `${DESCENDING_LADDER_FILLER_STEPS.join('-')} + peaje`, kind: 'descendingLadderFiller' },
    { label: `AMRAP ${timeDomain.amrapMin} min — escalera + peaje`, kind: 'ascendingLadderFiller' },
    // La triada de barra (WOD_BARBELL_LOAD_PERCENT) queda fuera a proposito: necesita un PR para
    // calcular su carga, y mantenimiento no hace cargas basadas en PR (ver arriba).
  ];
  const chosenFormat = regularFormats[Math.floor(rng() * regularFormats.length)];

  // Misma trifecta clasica que en el macrociclo completo: 1 gimnastico + 1 con carga + 1 monoestructural.
  const gymnasticsPool = pool.filter((m) => getWodDomain(m.id) === 'gymnastics');
  const weightedPool = pool.filter((m) => getWodDomain(m.id) === 'weighted');
  const monoPool = pool.filter((m) => getWodDomain(m.id) === 'monostructural');
  const domainOrder = [gymnasticsPool, weightedPool, monoPool];

  const title = generateWodName();
  const wodRampNote = wodRampActive ? ' Rampa de vuelta activa — formato más suave a propósito mientras coges ritmo de nuevo.' : '';
  const notes = `${WOD_FORMAT_RATIONALE[chosenFormat.kind]}${wodRampNote}`;

  if (chosenFormat.kind === 'descendingLadderFiller' || chosenFormat.kind === 'ascendingLadderFiller') {
    const isAscending = chosenFormat.kind === 'ascendingLadderFiller';
    const mainPool = preferRepBased(rng() < 0.5 ? weightedPool : gymnasticsPool);
    const usedForLadder = new Set(recentIds);
    const main = pickVaried(mainPool, usedForLadder);
    if (main) {
      usedForLadder.add(main.id);
      const filler = pickVaried(monoPool, usedForLadder);
      if (filler) {
        const steps = isAscending ? ASCENDING_LADDER_FILLER_STEPS : DESCENDING_LADDER_FILLER_STEPS;
        const laddedNotes = isAscending ? `${notes} Sigue +2 reps cada escalón hasta que se acabe el reloj.` : notes;
        return buildLadderFillerEntries(main, filler, steps, undefined, chosenFormat.label, title, laddedNotes);
      }
    }
    // Sin candidatos suficientes hoy — cae al reparto normal de abajo.
  }

  const picks: Movement[] = [];
  const usedIds = new Set(recentIds);
  function pickFrom(domainPool: Movement[]): void {
    const remaining = domainPool.filter((m) => !picks.some((p) => p.id === m.id));
    const fallback = pool.filter((m) => !picks.some((p) => p.id === m.id));
    const pick = pickVaried(remaining.length > 0 ? remaining : fallback, usedIds);
    if (pick) {
      picks.push(pick);
      usedIds.add(pick.id);
    }
  }
  domainOrder.forEach(pickFrom);

  return picks.map((m) => ({
    block: 'wod',
    movementId: m.id,
    reps: WOD_PRESCRIPTION[m.id] ?? '12-15',
    format: chosenFormat.label,
    title,
    notes,
  }));
}

/** Como buildWarmupBlock: 1 estiramiento especifico del patron de hoy + 2 mas variados del pool general/recuperacion. */
function buildCooldownBlock(
  strengthPattern: MovementPattern,
  recentIds: Set<string>,
  /** Patrones que evitan los avisos de molestia activos: la vuelta a la calma tampoco lleva, p.ej., un estiramiento en sentadilla profunda con la rodilla mal. */
  avoidedPatterns: Set<MovementPattern> = new Set(),
): SessionBlockResult[] {
  const tag = COOLDOWN_TAG_BY_PATTERN[strengthPattern];
  const specificPool = filterAvoidingPain(tag ? getMovementsByBlock('cooldown').filter((m) => m.tags.includes(tag)) : [], avoidedPatterns);
  const generalPool = filterAvoidingPain(
    getMovementsByBlock('cooldown').filter((m) => m.tags.includes('general') || m.tags.includes('recuperacion')),
    avoidedPatterns,
  );

  const specificPick = pickVaried(specificPool, recentIds);
  const usedIds = specificPick ? new Set([...recentIds, specificPick.id]) : recentIds;
  const fillerPool = [...generalPool, ...specificPool].filter((m) => m.id !== specificPick?.id);
  const fillerPicks = pickManyVaried(fillerPool, specificPick ? 2 : 3, usedIds);

  const picks = specificPick ? [specificPick, ...fillerPicks] : fillerPicks;
  return picks.map((m) => ({ block: 'cooldown', movementId: m.id }));
}

/**
 * Oly del viernes de doble WOD: simetrico entre familias, no "una a fondo + toque ligero de la otra"
 * como el resto de la semana (`buildOlyBlock` con `combined: true`) — a peticion del usuario, para no
 * perder frecuencia de ninguna familia el dia que mas carga condicion fisica. Siempre las mismas dos
 * parejas: Squat Snatch + un accesorio de snatch, Clean & Jerk + un accesorio de clean. El accesorio
 * sale del mismo pool de "primer tecnico" que usa cualquier otro dia de oly (hang/tiron/balance/drop...),
 * con el mismo sesgo por semana del meso, asi que varia semana a semana igual que el resto del programa.
 * Las cargas usan la MISMA formula que un dia de oly normal (PR * % de la semana del meso *
 * autorregulacion * calibracion de respuesta * peso corporal * dosis del dia) — el coach decide el peso
 * sabiendo el progreso real, no un numero fijo. Sin familia/combinado planificados por semana (ver
 * `weekPlan.buildMicrocyclePlan`): este hueco no depende de esa alternancia, siempre toca lo mismo.
 */
function buildFridayOlyBlock(ctx: {
  week: 1 | 2 | 3 | 4;
  prs: PersonalRecords;
  variantPrs: VariantPersonalRecords | undefined;
  recentIds: Set<string>;
  avoidedPatterns: Set<MovementPattern>;
  acwrZone: AcwrZone;
  olyRampFactor: number;
  readinessCheck: ReadinessCheck | undefined;
  painReintro: Map<MovementPattern, number>;
  patternFatigue: Map<MovementPattern, PatternFatigue>;
  responseProfile: ResponseProfile;
  dose: DayDose;
  history: SessionHistoryEntry[];
  date: Date;
}): { blocks: SessionBlockResult[]; reasons: string[] } {
  if (ctx.avoidedPatterns.has('olyLift')) {
    return { blocks: [], reasons: ['Oly saltado hoy — tienes un aviso de molestia activo que afecta a hombro o cadera.'] };
  }
  const { week, prs, variantPrs, recentIds, responseProfile, history, date } = ctx;

  const responseBias = clampResponseBias(responseProfile.rpe.bias);
  const rpeAutoreg = getRpeAutoregFactor(history, date, responseProfile.rpe.reliability);
  const readiness = getReadinessFactor(ctx.readinessCheck);
  const reintroFactor = getPainReintroFactor(ctx.painReintro, ['olyLift']);
  const reintroNote = reintroFactor < 1 ? ' Reintroducción progresiva tras tu aviso de molestia — la carga olímpica vuelve poco a poco.' : '';
  const fatigueFactor = getPatternFatigueFactor(ctx.patternFatigue, ['olyLift']);
  const fatigueNote = fatigueFactor < 1 ? ' El trabajo olímpico lleva bastante carga esta semana — carga algo más baja para que hombro y cadera asimilen.' : '';
  const autoregFactor =
    combineAutoregFactors(getAutoregFactor(ctx.acwrZone), rpeAutoreg.factor, readiness.factor, responseBias) * ctx.olyRampFactor * reintroFactor * fatigueFactor;
  const rampNote = ctx.olyRampFactor < 1 ? ' Rampa de vuelta activa — carga reducida a propósito mientras coges ritmo de nuevo.' : '';
  const bwFactor = bodyweightLoadFactor(responseProfile);
  const bwNote = bwFactor < 1 ? ' Vienes perdiendo peso corporal — bajamos un poco la carga hasta que se estabilice.' : '';
  const scheme = OLY_WEEK_SCHEMES[week];

  function buildFamily(family: OlyFamily): SessionBlockResult[] {
    const main = getMovementById(family === 'snatch' ? 'snatch' : 'clean-and-jerk');
    if (!main) return [];

    const liftKey = resolveOlyPRKey(main) ?? resolveVariantPRKey(main);
    const loadCalibFactor = perLiftLoadFactor(responseProfile, liftKey);
    const calibFactor = loadCalibFactor !== 1 ? loadCalibFactor : setFeelLoadFactor(responseProfile, liftKey);
    const progressionFactor = liftProgressionFactor(responseProfile.progression, liftKey);
    const setFeelFactor = calibFactor * progressionFactor;
    const progressionNoteText = progressionNote(progressionFactor);
    const setFeelNote =
      loadCalibFactor !== 1
        ? ` Ajustado a tu 1RM estimado por las series reales que registraste (${loadCalibFactor > 1 ? 'ibas sobrado, subimos' : 'venías justo, bajamos'}).`
        : calibFactor < 1
          ? ' Tus valoraciones de la primera serie en este levantamiento venían pesadas — ajustamos la carga un pelín a la baja.'
          : calibFactor > 1
            ? ' Tus valoraciones de la primera serie en este levantamiento venían sobradas — subimos la carga un pelín.'
            : '';
    const mainLoadKg = roundToNearestPlate(
      resolveOlyPR(main, prs, family, variantPrs) * scheme.percent * autoregFactor * setFeelFactor * bwFactor * ctx.dose.strengthLoad * (ctx.dose.hardLoad ?? 1),
    );

    // Calentamiento de barra propio para esta familia (grip y posiciones distintas de la otra) — misma
    // estructura que cualquier otro dia de oly: Burgener con PVC, complejo de barra vacia, rampa hasta
    // el primer peso de trabajo.
    const barbellPrimer: SessionBlockResult[] = [
      {
        block: 'oly',
        movementId: family === 'snatch' ? 'burgener-warmup-snatch' : 'burgener-warmup-clean',
        subgroup: 'Calentamiento de barra',
        reps: 'PVC · 3-5 reps/posición',
        notes: `Ya vienes en caliente del WOD — aquí solo barra, sin movilidad. Burgener con PVC y complejo de barra vacía, y luego sube en 3-4 series hasta tu primer peso de trabajo (${mainLoadKg} kg). Prioriza posiciones y velocidad de codos, no la carga.`,
      },
      { block: 'oly', movementId: 'barbell-warmup-complex', subgroup: 'Calentamiento de barra', reps: '2-3 rondas' },
      { block: 'oly', movementId: 'movement-specific-primer', subgroup: 'Calentamiento de barra', reps: '3-4 series ascendentes', loadKg: mainLoadKg },
    ];

    const mainEntry: SessionBlockResult = {
      block: 'oly',
      movementId: main.id,
      sets: scheme.sets,
      reps: String(scheme.reps),
      loadKg: mainLoadKg,
      notes: `${scheme.coachNote}${setFeelNote}${progressionNoteText}${reintroNote}${fatigueNote}${rampNote}`.trim(),
      ...(scheme.reps >= 2 ? { repStyle: 'touch-and-go' as const } : {}),
    };

    // Accesorio: mismo pool y sesgo por semana del meso que el "primer" de un dia de oly normal (hang,
    // tiron, balance, drop...) — nunca el jerk suelto ni la propia barra completa.
    const familyPool = getMovementsByBlock('oly').filter((m) =>
      family === 'snatch' ? m.id.includes('snatch') : m.id.includes('clean') || m.id.includes('jerk'),
    );
    const accessoryCandidates = familyPool.filter((m) => m.id !== main.id && m.progressionOf && !/jerk/.test(m.id));
    const weekAccessories = accessoryCandidates.filter((m) => OLY_PRIMER_WEEK_BIAS[week].test(m.id));
    const accessoryPool = weekAccessories.length > 0 ? weekAccessories : accessoryCandidates;
    const accessoryMovement = pickVaried(accessoryPool, recentIds);
    if (!accessoryMovement) return [...barbellPrimer, mainEntry];

    const accessoryLoadKg = roundToNearestPlate(
      resolveOlyPR(accessoryMovement, prs, family, variantPrs) * scheme.percent * primerLoadFactor(accessoryMovement.id) * autoregFactor,
    );
    const accessoryEntry: SessionBlockResult = {
      block: 'oly',
      movementId: accessoryMovement.id,
      sets: scheme.sets,
      reps: '2-3',
      loadKg: accessoryLoadKg,
      notes: `Accesorio de ${family === 'snatch' ? 'snatch' : 'clean'} — prioriza posición, no peso.${OLY_PRIMER_PHASE_NOTE[week]}`,
    };

    return [...barbellPrimer, mainEntry, accessoryEntry];
  }

  const blocks = [...buildFamily('snatch'), ...buildFamily('clean')];
  const reasons = collectReasons(
    'Viernes: oly de las dos familias para no perder frecuencia — Squat Snatch y Clean & Jerk, cada uno con su accesorio.',
    bwNote,
    reintroNote,
    fatigueNote,
    rampNote,
  );
  return { blocks, reasons };
}

/**
 * Dia de doble WOD (ver `doubleWodSlot`): acondicionamiento (dos piezas) + oly, sin fuerza ni accesorios.
 *  - Parte 1: pieza corta e intensa del generador normal (sin benchmark, sin chipper ni WOD real).
 *  - Parte 2: WOD real de la biblioteca elegido para complementar a la 1 (`pickLibraryPartB`); si no hay
 *    nada compatible, otro WOD generado de formato distinto.
 *  - Oly, al final (ya en caliente del WOD, como cualquier otro dia): `buildFridayOlyBlock` — simetrico,
 *    Squat Snatch + su accesorio y Clean & Jerk + su accesorio, para no perder frecuencia de ninguna
 *    familia el dia que mas carga condicion fisica.
 * Entre las dos piezas de WOD, 5-10 min de descanso (como indica PushJerk). El core del dia, si toca, va al final.
 */
function buildDoubleWodDay(ctx: {
  macroId: string;
  dateIso: string;
  date: Date;
  week: 1 | 2 | 3 | 4;
  phaseProgress: PhaseProgress;
  profile: AthleteProfile;
  goals: Goal[];
  history: SessionHistoryEntry[];
  recentIds: Set<string>;
  excludePatterns: Set<MovementPattern>;
  avoidedPatterns: Set<MovementPattern>;
  dayPlan: DayPlan;
  responseProfile: ResponseProfile;
  plannedEnergy: EnergySystem | null;
  plannedDomain: WodDomain | null;
  dayDose: DayDose;
  wodLoadFactor: number;
  coreToday: boolean;
  acwrZone: AcwrZone;
  olyRampFactor: number;
  readinessCheck: ReadinessCheck | undefined;
  painReintro: Map<MovementPattern, number>;
  patternFatigue: Map<MovementPattern, PatternFatigue>;
  olyDose: DayDose;
}): DailySession {
  const { week, profile, history, recentIds, excludePatterns, avoidedPatterns } = ctx;
  const bodyweightKg = latestBodyweightKg(profile.bodyweightLog);
  // La parte 1 es corta e intensa: sistema energetico de umbral o potencia (nunca base aerobica larga).
  const energyA: EnergySystem | null =
    ctx.plannedEnergy === 'base-aerobica' || ctx.plannedEnergy === 'recuperacion' ? 'umbral' : ctx.plannedEnergy;
  const doseA: DayDose = { ...ctx.dayDose, wodVolume: clampDose(ctx.dayDose.wodVolume * 0.85, 0.6, 1.2) };
  const SHORT_ONLY: readonly WodFormatKind[] = ['library', 'chipper', 'cardioChipper'];

  // Oly al cierre del dia (ver `buildFridayOlyBlock`): simetrico, Squat Snatch + accesorio y Clean &
  // Jerk + accesorio, sin depender del reparto semanal de familias. Se decide ANTES que el WOD para que regenerar el
  // WOD (otra semilla) no mueva las elecciones del oly.
  const { blocks: olyBlock, reasons: olyReasons } = buildFridayOlyBlock({
    week,
    prs: profile.prs,
    variantPrs: profile.variantPrs,
    recentIds,
    avoidedPatterns,
    acwrZone: ctx.acwrZone,
    olyRampFactor: ctx.olyRampFactor,
    readinessCheck: ctx.readinessCheck,
    painReintro: ctx.painReintro,
    patternFatigue: ctx.patternFatigue,
    responseProfile: ctx.responseProfile,
    dose: ctx.olyDose,
    history,
    date: ctx.date,
  });

  const effort = WOD_EFFORT_BY_WEEK[week];
  const effortNote = ` Esfuerzo de hoy: RPE ~${effort.rpe} — ${effort.intent}.`;
  const activePain = getActivePainFlags(profile.painFlags, ctx.dateIso);
  const reasons: string[] = [
    'Hoy toca doble WOD: dos piezas de acondicionamiento con 5-10 min de descanso entre ellas, y sin fuerza ni oly.',
    ...(activePain.length > 0
      ? [
          `Tienes un aviso de molestia activo (${[...new Set(activePain.map((f) => PAIN_AREA_LABEL[f.area].toLowerCase()))].join(', ')}): el WOD y el calentamiento evitan los movimientos de esa zona.`,
        ]
      : []),
  ];

  // Las DOS piezas salen de programaciones reales (ver `pickRealWod`): la parte 1 corta e intensa y la parte 2 un
  // WOD que la complementa (otro dominio, ningun movimiento ni patron compartido, otro formato). "Regenerar": solo las
  // piezas del WOD toman la semilla de la variante; el oly y el resto del dia no cambian.
  let real: { a: NonNullable<ReturnType<typeof pickRealWod>>; b: NonNullable<ReturnType<typeof pickRealWod>> } | null = null;
  if (realWodSelection) {
    const plan = resolveEnergySystemPlan(energyA ?? 'umbral');
    const base = WOD_TIME_DOMAIN[week].amrapMin * plan.durationScale;
    const targetA = Math.min(10, Math.max(5, Math.round(base * doseA.wodVolume * 0.55)));
    const targetB = Math.min(16, Math.max(9, Math.round(base * ctx.dayDose.wodVolume * 0.85)));
    const lightPref = Math.min(1, Math.max(0, (1 - ctx.wodLoadFactor) / 0.15, ctx.dayDose.dayIntensity === 'baja' ? 0.25 : 0));
    const competicionGoal = pickPriorityGoal(ctx.goals, (g) => g.type === 'preparar-competicion');
    const common = {
      history,
      recentBenchmarkIds: new Set([...recentIds].filter((id) => id.startsWith('benchmark:')).map((id) => id.replace('benchmark:', ''))),
      prs: profile.prs,
      bodyweightKg,
      loadFactor: ctx.wodLoadFactor,
      effortNote,
      paceCue: plan.paceCue,
    };
    const baseCtx = {
      energy: energyA ?? ('umbral' as EnergySystem),
      leadDomain: ctx.plannedDomain,
      lowInterference: false,
      lightPref,
      competitionPeak: Boolean(competicionGoal) && (week === 3 || getGoalProgress(competicionGoal!, history) >= 0.5),
      excludePatterns,
      // El oly del viernes (snatch y clean & jerk) ya carga la halterofilia: las piezas del WOD la esquivan si pueden.
      softAvoidPatterns: new Set<MovementPattern>(['olyLift']),
      painAvoided: ctx.avoidedPatterns,
      maxMovements: 5,
      allowedSources: profile.wodSources,
    };
    const a = withWodVariant(ctx.macroId, `${ctx.dateIso}:a`, () =>
      pickRealWod({ ...common, ctx: { ...baseCtx, targetMin: targetA, excludeFormats: ['chipper'] }, part: 1 }),
    );
    const b = a
      ? withWodVariant(ctx.macroId, `${ctx.dateIso}:b`, () =>
          pickRealWod({
            ...common,
            ctx: {
              ...baseCtx,
              energy: 'umbral' as EnergySystem,
              leadDomain: null,
              targetMin: targetB,
              excludeMovementIds: new Set(a.wod.movementIds),
              complement: {
                domain: a.wod.leadDomain,
                patterns: new Set(a.wod.movementIds.map((id) => getMovementById(id)?.pattern).filter((p): p is MovementPattern => Boolean(p))),
                format: a.wod.format,
              },
            },
            part: 2,
            alsoRecentIds: [a.wod.id],
          }),
        )
      : null;
    if (a && b) real = { a, b };
  }

  // Respaldo: si no hay dos WODs reales compatibles (molestias, repetidos), decide el generador como antes.
  const kindOutA: { kind?: WodFormatKind; reasons?: string[] } = { reasons: [] };
  const rawA = real
    ? []
    : withWodVariant(ctx.macroId, `${ctx.dateIso}:a`, () =>
        buildWodBlock(
          ctx.dayPlan, week, profile.trainingDaysPerWeek, recentIds, excludePatterns, ctx.goals, false, history, false,
          profile.prs, ctx.responseProfile, 'mixto', energyA, doseA, bodyweightKg, undefined, ctx.wodLoadFactor, kindOutA,
          ctx.plannedDomain, undefined, { noBenchmark: true, excludeKinds: SHORT_ONLY, painAvoided: ctx.avoidedPatterns },
        ),
      );
  const partA: SessionBlockResult[] = real
    ? real.a.blocks
    : rawA.map((b) => ({
        ...b,
        wodKind: kindOutA.kind,
        wodPart: 1 as const,
        notes: `Parte 1 de 2 — pieza corta e intensa; luego 5-10 min de descanso antes de la parte 2. ${b.notes ?? ''}`.trim(),
      }));
  reasons.push(...(real ? [`Parte 1: ${real.a.reasons.join(' ')}`, `Parte 2: ${real.b.reasons.join(' ')}`] : (kindOutA.reasons ?? [])));

  // Parte 2 (respaldo): WOD real de la biblioteca que complementa a la parte 1.
  const libB = real ? null : withWodVariant(ctx.macroId, `${ctx.dateIso}:b`, () => pickLibraryPartB(partA, history, excludePatterns, ctx.avoidedPatterns));
  let partB: SessionBlockResult[];
  if (real) {
    partB = real.b.blocks;
  } else if (libB) {
    partB = serveLibraryWod(
      libB,
      `Parte 2 de 2 — tras 5-10 min de descanso; ${WOD_FORMAT_RATIONALE.library}${effortNote}`,
      profile.prs,
      bodyweightKg,
      ctx.wodLoadFactor,
    ).map((b) => ({ ...b, wodKind: 'library', wodPart: 2 as const }));
    reasons.push(`La parte 2 es un WOD real de PushJerk (${libB.date}) elegido para complementar a la parte 1: otro dominio y sin repetir patrones.`);
  } else {
    const kindOutB: { kind?: WodFormatKind; reasons?: string[] } = { reasons: [] };
    const idsA = new Set([...recentIds, ...partA.map((b) => b.movementId)]);
    const rawB = withWodVariant(ctx.macroId, `${ctx.dateIso}:c`, () =>
      buildWodBlock(
        ctx.dayPlan, week, profile.trainingDaysPerWeek, idsA, excludePatterns, ctx.goals, false, history, false,
        profile.prs, ctx.responseProfile, 'mixto', energyA, doseA, bodyweightKg, undefined, ctx.wodLoadFactor, kindOutB,
        ctx.plannedDomain, undefined, { noBenchmark: true, excludeKinds: [...SHORT_ONLY, ...(kindOutA.kind ? [kindOutA.kind] : [])], painAvoided: ctx.avoidedPatterns },
      ),
    );
    partB = rawB.map((b) => ({
      ...b,
      wodKind: kindOutB.kind,
      wodPart: 2 as const,
      notes: `Parte 2 de 2 — tras 5-10 min de descanso. ${b.notes ?? ''}`.trim(),
    }));
    reasons.push('La parte 2 es un WOD generado de formato distinto a la parte 1 (no había un WOD real compatible).');
  }

  const wodBlocks = [...partA, ...partB];
  // Un WOD servido como tarjeta (`benchmark:…`) aporta sus movimientos reales al calentamiento y al core del dia.
  const wodIds = wodBlocks.flatMap((b) => (b.wodCatalogId ? realWodMovementIds(b.wodCatalogId) ?? [] : [b.movementId]));
  const doubleRamp = wodRampOf(wodBlocks);
  const leadPattern =
    getMovementById(partA[0]?.wodCatalogId ? realWodMovementIds(partA[0].wodCatalogId)?.[0] ?? '' : partA[0]?.movementId ?? '')?.pattern ??
    ctx.dayPlan.strengthPattern;
  const hasLoad = wodBlocks.some((b) => (b.loadKg ?? 0) > 0 || Object.keys(b.benchmarkLoads ?? {}).length > 0);
  const warmupBlock = buildWarmupBlock(
    leadPattern,
    recentIds,
    { ...doubleRamp, movementIds: doubleRamp.movementIds.length > 0 ? doubleRamp.movementIds : wodIds, weighted: hasLoad || doubleRamp.weighted },
    avoidedPatterns,
    prehabNeeds(getActivePainFlags(profile.painFlags, ctx.dateIso).map((f) => f.area), ctx.readinessCheck?.soreZones),
  );

  const coreBlock = ctx.coreToday
    ? buildCoreBlock(
        leadPattern,
        new Set([...recentIds, ...wodIds]),
        avoidedPatterns,
        'Circuito de core para cerrar el día de doble WOD — 3 rondas, poco descanso entre ejercicios.',
      )
    : [];
  const cooldownBlock = buildCooldownBlock(leadPattern, recentIds, avoidedPatterns);

  return {
    date: ctx.dateIso,
    mesocycleWeek: week,
    isRestDay: false,
    blocks: [...warmupBlock, ...wodBlocks, ...olyBlock, ...coreBlock, ...cooldownBlock],
    doubleWod: true,
    dayEmphasis: 'metcon',
    coachReasons: Array.from(new Set([...reasons, ...olyReasons])),
    energySystem: energyA ?? undefined,
    dayIntensity: ctx.dayDose.dayIntensity === 'media' ? undefined : ctx.dayDose.dayIntensity,
    phaseWeekInPhase: ctx.phaseProgress.weekInPhase,
    phaseLengthWeeks: ctx.phaseProgress.phaseLengthWeeks,
  };
}

/** Sesión de un día de competición: no hay nada que programar, solo cómo afrontarlo. */
function competitionDaySession(macro: Macrocycle, date: Date, comp: CompetitionDay): DailySession {
  const phaseProgress = resolveMacrocyclePhase(macro, date);
  return {
    date: toLocalIsoDate(date),
    mesocycleWeek: phaseProgress.phaseIndex,
    isRestDay: true,
    blocks: [],
    competition: competitionInfo(comp),
    coachReasons: [
      `${comp.label}: ${comp.guidance}`,
      'Calienta como un WOD: 15-20 min con los movimientos de la prueba y 2-3 aproximaciones a ritmo de competición.',
      'Dosifica el esfuerzo desde la primera prueba: el ritmo que puedas repetir gana al sprint que te apaga.',
    ],
    phaseWeekInPhase: phaseProgress.weekInPhase,
    phaseLengthWeeks: phaseProgress.phaseLengthWeeks,
  };
}

/**
 * Sesión del día con el macrociclo activo. Si hay una competición cerca (`preparar-competicion`), la cuenta atrás
 * (ver `competition.ts`) fuerza la semana de entreno, recorta el volumen en el taper, programa el simulacro y deja
 * libre el día de la prueba; aquí se anota la fase en la sesión y se explica en el resumen del día.
 */
export function generateDailySession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  macro: Macrocycle,
  date: Date = new Date(),
  goals: Goal[] = [],
): DailySession {
  const comp = resolveCompetitionDay(profile, history, date, goals);
  if (comp?.eventDay) return competitionDaySession(macro, date, comp);
  const session = generateDailySessionCore(profile, history, macro, date, goals, comp);
  if (!comp) return session;
  return { ...session, competition: competitionInfo(comp), coachReasons: [`${comp.label}: ${comp.guidance}`, ...(session.coachReasons ?? [])] };
}

function generateDailySessionCore(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  macro: Macrocycle,
  date: Date,
  goals: Goal[],
  comp: CompetitionDay | null,
): DailySession {
  // Temporada 2027: el día está escrito de antemano (ver `temporada2027.ts`). Es siempre de 6 días con el reparto semanal.
  const temporada = macro.plan === TEMPORADA_ID ? temporadaDay(toLocalIsoDate(date)) : null;
  const planLabel = temporada ? `Semana ${temporada.week.n} · ${TEMPORADA_BLOCK_LABEL[temporada.week.block]}` : undefined;
  if (temporada) profile = { ...profile, trainingDaysPerWeek: 6, strengthSplit: 'weekly' };
  const phaseProgress = resolveMacrocyclePhase(macro, date);
  const calendarWeek = phaseProgress.phaseIndex;
  const weekdayIndex = getWeekdayIndex(date);
  const dayPlan = getDayPlan(weekdayIndex, profile.trainingDaysPerWeek);
  const dateIso = toLocalIsoDate(date);

  if (!dayPlan.isTrainingDay) {
    return {
      date: dateIso,
      mesocycleWeek: calendarWeek,
      isRestDay: true,
      blocks: [],
      phaseWeekInPhase: phaseProgress.weekInPhase,
      phaseLengthWeeks: phaseProgress.phaseLengthWeeks,
    };
  }

  if (temporada?.rest) {
    return {
      date: dateIso,
      mesocycleWeek: calendarWeek,
      isRestDay: true,
      blocks: [],
      coachReasons: [temporada.rest],
      planLabel,
      phaseWeekInPhase: phaseProgress.weekInPhase,
      phaseLengthWeeks: phaseProgress.phaseLengthWeeks,
    };
  }

  const recentIds = getRecentMovementIds(history);
  const avoidedPatterns = getAvoidedPatterns(profile.painFlags, dateIso);
  const painReintro = getPainReintroPatterns(profile.painFlags, dateIso);
  const readinessCheck = getReadinessCheckForDate(profile.readinessLog, dateIso);
  // Piernas cargadas por una carrera, bici o entreno de equipo duros de ayer: cuentan como agujetas fuertes de piernas (ver `engine/legsFatigue.ts`).
  const legsFatigue = legsFatigueFromYesterday(profile, history, dateIso);
  const soreZonesToday = withLegsFatigue(readinessCheck?.soreZones, legsFatigue);
  // Prehab: las zonas con molestia activa o agujetas hoy suman una activación suave al calentamiento.
  const prehab = prehabNeeds(getActivePainFlags(profile.painFlags, dateIso).map((f) => f.area), soreZonesToday);

  // Semáforo del día (ver `engine/dayLight.ts`): solo con el check-in de hoy, y no al planificar la semana (ahí las sesiones de
  // los días anteriores son simuladas y su nota inventada). Un día que ya es de recuperación no lleva semáforo.
  const naturalRecovery = (dayPlan.isRecoveryDay && !temporada?.testWod) || Boolean(comp?.recoverySession);
  const light = planningPass || naturalRecovery ? null : resolveDayLight(profile, history, date, readinessCheck, comp);
  // Elegiste «Completo» en un día ámbar: sin recortes, y sin aplazar tests ni el doble WOD por cómo llegas.
  const fullByChoice = light?.choice === 1 && light.color === 'verde';

  // La víspera de una competición es siempre de recuperación activa, caiga en el día de la semana que caiga; y un día rojo
  // del semáforo se convierte en esa misma recuperación activa.
  if (naturalRecovery || light?.color === 'rojo') {
    const warmupBlock = buildWarmupBlock(dayPlan.strengthPattern, recentIds, null, avoidedPatterns, prehab);
    // Temporada: el jueves suave está escrito. Un día rojo o la víspera de competir siguen como siempre.
    const seasonEasy =
      temporada && !comp?.recoverySession && light?.color !== 'rojo'
        ? serveSeasonEasy(temporada.week.n, new Set([...avoidedPatterns, ...soreStrongPatterns(soreZonesToday)]), profile)
        : null;
    const recoveryWodBlock = seasonEasy?.blocks ?? buildRecoveryWodBlock(recentIds, avoidedPatterns);
    // El jueves, aunque sea de recuperación, handstand walk o muscle-up (en versión ligera). La víspera de una competición no.
    const thursdaySkill =
      getWeekdayIndex(date) === 3 && !comp?.recoverySession
        ? buildSkillFocusEntries(
            profile.skillFocus,
            dateIso,
            // El hueco del jueves entre los días de skill (ver `skillSlotOf`); fuera de ellos, el segundo.
            Math.max(0, SKILL_DAY_INDICES[profile.trainingDaysPerWeek].includes(dayPlan.trainingDayIndex) ? skillSlotOf(profile.trainingDaysPerWeek, dayPlan.trainingDayIndex) : 1),
            (id) => {
              const m = getMovementById(id);
              return Boolean(m) && avoidsMovement(avoidedPatterns, m!);
            },
            true,
          )
        : null;
    // En la temporada manda el plan: el jueves, las dos habilidades en versión ligera.
    const seasonSkills =
      temporada && !comp?.recoverySession
        ? temporada.skills.flatMap((skill) =>
            skillEntriesOf(profile.skillFocus, skill, dateIso, (id) => avoidsMovement(avoidedPatterns, getMovementById(id)!), true, ''),
          )
        : null;
    const recoverySkillBlock = seasonSkills ?? thursdaySkill ?? buildRecoverySkillBlock(recentIds, avoidedPatterns);
    // El día de recuperación activa (calendario de 6) lleva además el remate de brazos: bajo SNC,
    // aislado, sin robar sitio a los días principales. En un día rojo no: hoy no se añade nada.
    // En la temporada tampoco: el jueves es suave de verdad.
    const armsBlock = naturalRecovery && !temporada ? buildArmsBlock(avoidedPatterns) : [];
    const cooldownBlock = buildCooldownBlock(dayPlan.strengthPattern, recentIds, avoidedPatterns);

    return {
      date: dateIso,
      mesocycleWeek: calendarWeek,
      isRestDay: false,
      // En la temporada la gimnasia va siempre al principio, con la cabeza fresca.
      blocks: [...warmupBlock, ...(temporada ? [...recoverySkillBlock, ...recoveryWodBlock] : [...recoveryWodBlock, ...recoverySkillBlock]), ...armsBlock, ...cooldownBlock],
      ...(light ? { dayLight: light, coachReasons: [lightReason(light, { push: false, hasAccessory: false })] } : {}),
      ...(planLabel ? { planLabel } : {}),
      ...(() => {
        const due = light?.color === 'rojo' && dayPlan.trainingDayIndex === 0 ? testCandidate(profile, history, dateIso) : null;
        return due ? { levelTestPostponed: { key: due.key, reason: testSkippedByAthlete(profile, dateIso) ? ('tu' as const) : ('preparacion' as const) } } : {};
      })(),
      phaseWeekInPhase: phaseProgress.weekInPhase,
      phaseLengthWeeks: phaseProgress.phaseLengthWeeks,
    };
  }

  const acwrResult = computeAcwr(history, date);
  // Cold-start del ACWR: sin >=4 sesiones en la ventana cronica, `computeAcwr` fuerza la zona a
  // 'moderada' (−5% de carga) por precaucion. Pero si el atleta ya trae PRs reales editados (o un
  // registro de fechas de entreno), es evidencia de que entrena — no de que vuelve desentrenado.
  // En ese caso se mantiene el aviso de "empezamos conservador" pero sin el recorte de carga.
  const knownAthlete = (profile.prLog?.length ?? 0) > 0 || (profile.trainingDatesLog?.length ?? 0) > 0;
  const acwrZone: AcwrZone =
    acwrResult.coldStart && knownAthlete && acwrResult.zone === 'moderada' ? 'optima' : acwrResult.zone;
  // Perfil de respuesta del atleta (ver responseProfile.ts) — el motor solo lo aplica cuando hay
  // datos suficientes (`engineResponseProfile` devuelve el neutro si no). Individualiza: cuanto se
  // fia del RPE, sesgo de reporte, ritmo de progreso por lift, y velocidad de recuperacion.
  const responseProfile = engineResponseProfile(
    computeResponseProfile(history, profile.prLog, date, profile.setFeedbackLog, profile.bodyweightLog, profile.workLog, profile.prs, {
      log: profile.progressionLog,
      settings: profile.progressionSettings,
    }),
  );
  const resolved = resolveTrainingWeek(
    calendarWeek,
    acwrZone,
    goals,
    date,
    responseProfile.recovery.tier,
    history,
    responseProfile.rpe.reliability,
    // Varios días seguidos con la preparación baja (o la HRV por debajo de tu rango): descarga sin esperar al calendario. Al planificar la semana no cuenta.
    !planningPass && sustainedLowReadiness(profile, history, dateIso) !== null,
  );
  // La temporada lleva sus descargas escritas: ni la carga ni las sensaciones la cambian de semana.
  const deloadReason = temporada ? undefined : resolved.reason;
  // La cuenta atras de la competicion fuerza la semana de entrenamiento (pico, taper…) — salvo que la seguridad
  // (ACWR alto, RPE sostenido) pida descarga: esa manda siempre.
  const week: 1 | 2 | 3 | 4 = temporada ? calendarWeek : comp?.week && !deloadReason ? comp.week : resolved.week;
  const isTaper = isCompetitionTaper(comp);
  // ¿Esta semana lleva dia de doble WOD? Es una decision de SEMANA, la misma para todos sus dias: si la
  // semana esta planificada manda el bloqueo del dia del hueco (doble o normal); sin bloqueo (vista previa,
  // semana aun sin planificar) se asume que si, salvo la primera semana del macrociclo, que va completa.
  // El microciclo saca el hueco de los dias de fuerza solo si la semana de verdad lo tiene: una semana sin
  // doble reparte fuerza y oly en todos sus dias, como siempre.
  // El hueco se decide con la semana de CALENDARIO del macro, no con la resuelta: una descarga forzada por la
  // carga (ACWR alto, RPE alto) no quita el hueco de la planificacion — la vetara, en su caso, el dia real.
  // Un bloqueo del dia del hueco solo cuenta si lleva la marca `doubleDecided` (lo planifico un motor que ya
  // conocia el doble); uno anterior, sin marca, no decide nada y el dia se resuelve con el estado de hoy.
  const doubleSlotIso = doubleWodSlotDate(date, profile.trainingDaysPerWeek, phaseProgress);
  const doubleSlotLock = doubleSlotIso ? profile.weeklyLocks?.[doubleSlotIso] : undefined;
  // Con la semana en descarga FORZADA ahora mismo (`week` 4 sin ser la 4 del calendario) el dia real no es doble,
  // asi que el microciclo reparte la fuerza en todos sus dias como en cualquier descarga (sin el hueco); al
  // PLANIFICAR (`planningPass`) esa descarga es un artefacto de la simulacion y no cuenta.
  const forcedDeloadNow = !planningPass && week === 4 && calendarWeek !== 4;
  const weekHasDouble =
    !temporada &&
    doubleSlotIso !== null &&
    !forcedDeloadNow &&
    weeksSinceStart(macro.startDate, new Date(`${doubleSlotIso}T12:00:00`)) > 0 &&
    (doubleSlotLock?.doubleDecided ? doubleSlotLock.doubleWod === true : true);
  const isDoubleSlotToday = weekHasDouble && dayPlan.trainingDayIndex === doubleWodSlot(profile.trainingDaysPerWeek, phaseProgress);
  // La tirada de "dia de test" se hace siempre (mismo consumo del RNG), pero el hueco del doble nunca es dia
  // de test: la semana ya lo planifico como acondicionamiento y un test de maximos ahi la descuadraria.
  const rolledTestDayFocus = resolveTestDayFocus(week);
  // Dia de solo fuerza (sabado de 6 dias, ver isStrengthOnlyDay): fuerza + accesorio + skill, sin WOD ni oly. No hay oly que
  // testear ese dia, asi que un test de oly se descarta; uno de fuerza si puede caer.
  const strengthOnlyDay = !temporada && isStrengthOnlyDay(profile.trainingDaysPerWeek, dayPlan.trainingDayIndex);
  // Con una competicion cerca no se testean maximos: un test es fatiga nueva justo cuando toca afinar.
  const testDayFocus = comp || isDoubleSlotToday || temporada ? null : strengthOnlyDay && rolledTestDayFocus === 'oly' ? null : rolledTestDayFocus;
  const strengthRampFactor = getRampFactor(profile.intensityRamp, 'strength', date);
  const olyRampFactor = getRampFactor(profile.intensityRamp, 'oly', date);
  const wodRampActive = isWodRampActive(profile.intensityRamp, date);
  // Test de «Tu nivel» (ver `levelTestPlan.ts`): el primer día de entreno de la semana, si toca y el día lo permite.
  const testDue = !temporada?.isTest && dayPlan.trainingDayIndex === 0 ? testCandidate(profile, history, dateIso) : null;
  const testWod = testDue ? benchmarkWorkouts.find((w) => w.id === TEST_WOD_ID[testDue.key]) : undefined;
  const testPostpone: LevelTestPostpone | null = !testDue || !testWod
    ? null
    : testSkippedByAthlete(profile, dateIso)
      ? 'tu'
      : comp && (comp.noTests || comp.simulacro || comp.recoverySession || comp.technicalLight || isTaper)
        ? 'competicion'
        : wodRampActive
          ? 'rampa'
          : deloadReason
            ? deloadReason === 'preparacion' ? 'preparacion' : 'descarga'
            : !planningPass && !fullByChoice && (light?.color === 'ambar' || getReadinessFactor(readinessCheck).isLow)
              ? 'preparacion'
              : testDayFocus
                ? 'maximo'
                : benchmarkConflictsWithPain(testWod, avoidedPatterns, getMovementById) || usesExcludedMovement(testWod.movements, testWod.format)
                  ? 'molestia'
                  : null;
  // Los tests de las semanas 1 y 25 de la temporada tienen su día en el plan; los de cada 4 semanas siguen saliendo los lunes.
  const seasonTestWod = temporada?.testWod ? benchmarkWorkouts.find((w) => w.id === TEST_WOD_ID[temporada.testWod!]) : undefined;
  const seasonTest =
    temporada?.testWod && seasonTestWod && !benchmarkConflictsWithPain(seasonTestWod, avoidedPatterns, getMovementById) && !usesExcludedMovement(seasonTestWod.movements, seasonTestWod.format)
      ? { key: temporada.testWod, wod: seasonTestWod }
      : null;
  const levelTest = seasonTest ?? (testDue && testWod && !testPostpone ? { key: testDue.key, wod: testWod } : null);
  const rawTestNote = levelTest ? testNote(testBriefing(profile, history, levelTest.key, dateIso)) : null;
  const levelTestNote =
    temporada && rawTestNote ? rawTestNote.replace('Hazlo antes de la fuerza, que hoy va ligera, y apunta', temporada.isTest ? 'Apunta' : 'Hazlo después de la fuerza y apunta') : rawTestNote;
  // Sesgo de desbalance entre levantamientos relacionados (Front Squat flojo vs Back Squat, etc.) —
  // se calcula una vez y lo comparten fuerza y oly. Solo el motor periodizado lo usa (no mantenimiento
  // ni programas con nombre), igual que el resto de senales del macrociclo.
  const imbalanceBias = getImbalanceBias(profile.prs, profile.variantPrs, history);
  // Fatiga por zona (ACWR por patron de movimiento): baja algo la carga del patron/oly que este
  // sobrecargado esta semana respecto a su propia norma, y excluye esas zonas del pool del WOD.
  const patternFatigue = computePatternFatigue(history, date);
  const fatiguedPatterns = overcookedPatterns(patternFatigue);

  // Planificador de microciclo (ver weekPlan.ts): reparte el patron de fuerza y la familia de oly
  // sobre LA SEMANA ENTERA de una vez, en vez de decidir cada dia en aislamiento. Se pasa como
  // preferencia base a los bloques; el forzado por objetivo, la sustitucion por dolor, el
  // anti-repeticion entre semanas y la autorregulacion siguen actuando encima, por dia.
  const strengthGoal = pickPriorityGoal(goals, (g) => (g.type === 'elevar-fuerza' || g.type === 'subir-pr') && Boolean(g.movementId));
  const olyGoal = pickPriorityGoal(goals, (g) => (g.type === 'mejorar-potencia' || g.type === 'subir-pr') && Boolean(g.movementId));
  const weeklySplit = usesWeeklySplit(profile);
  // Lo que el diagnostico del atleta inclina esta semana (ver programmingEmphasis.ts): nada cerca de una competicion.
  const emphasisNow = comp ? null : emphasisLevers(profile, dateIso);
  const microPlan = buildMicrocyclePlan({
    weeklySplit,
    emphasis: emphasisNow,
    doubleWodActive: weekHasDouble,
    macroId: macro.id,
    weekNumber: weeksSinceStart(macro.startDate, date) + 1,
    phase: week,
    trainingDaysPerWeek: profile.trainingDaysPerWeek,
    responseProfile,
    avoidedPatterns,
    goalForcedPattern: strengthGoal?.movementId ? getMovementById(strengthGoal.movementId)?.pattern ?? null : null,
    goalForcedFamily: olyGoal?.movementId ? (olyGoal.movementId.includes('snatch') ? 'snatch' : 'clean') : null,
  });
  // El hueco del doble WOD no tiene patron ni familia planificados (el microciclo lo saco de los dias de
  // fuerza, y el viernes monta su propio oly simetrico — ver `buildFridayOlyBlock`): si hoy acaba siendo
  // un dia normal —planificado sin doble, o vetado por seguridad—, fuerza y oly deciden por su cuenta
  // (ciclo natural + hueco semanal) en vez de heredar el relleno del plan.
  const plannedPattern = isDoubleSlotToday ? null : microPlan.strengthPattern[dayPlan.trainingDayIndex] ?? null;
  const plannedFamily = isDoubleSlotToday ? null : microPlan.olyFamily[dayPlan.trainingDayIndex] ?? null;
  const plannedOlyCombined = microPlan.olyCombined[dayPlan.trainingDayIndex] ?? false;
  const plannedOlyComplex = isDoubleSlotToday ? false : microPlan.olyComplex?.[dayPlan.trainingDayIndex] ?? false;
  const plannedEnergy = microPlan.energySystem[dayPlan.trainingDayIndex] ?? null;
  const plannedDomain = microPlan.wodDomain[dayPlan.trainingDayIndex] ?? null;

  // Dosis del dia = progresion DENTRO del mesociclo (el volumen/intensidad ondula a lo largo de las
  // semanas de la fase, no es plano) x onda de intensidad dura/media/suave de la semana. Se calcula
  // aqui una vez y se pasa a WOD, fuerza y accesorio. `week` (semana de entreno ya resuelta) manda
  // sobre la fase de calendario: en una descarga forzada -> fase 4 -> progresion plana, correcto.
  const weekProg = resolveWeekProgression(week, phaseProgress.weekInPhase, phaseProgress.phaseLengthWeeks);
  const dayIntensity: DayIntensity = microPlan.dayIntensity[dayPlan.trainingDayIndex] ?? 'media';
  // En el taper de una competicion el volumen baja (`comp.volumeScale`) y la intensidad (carga) se mantiene.
  const compScale = comp?.volumeScale ?? 1;
  const dayDose: DayDose = {
    wodVolume: clampDose(weekProg.wodVolume * INTENSITY_VOL[dayIntensity], 0.72, 1.2) * compScale,
    strengthSets: clampDose(weekProg.strengthVolume * INTENSITY_VOL[dayIntensity], 0.75, 1.18) * compScale,
    strengthLoad: clampDose(weekProg.strengthLoad * INTENSITY_LOAD[dayIntensity], 0.93, 1.07),
    dayIntensity,
  };

  // Enfasis del dia segun la fase (ver `resolveDayEmphasis`): 'fuerza' = solo barra, sin WOD;
  // 'metcon' = solo condicion fisica, sin fuerza pesada; 'mixto' = ambos, como siempre. Dos
  // anulaciones: en taper el ultimo dia de la semana es un metcon de simulacion, y un dia de test
  // de maximo nunca se salta la fuerza/oly.
  let dayEmphasis = resolveDayEmphasis(week, dayPlan.trainingDayIndex, profile.trainingDaysPerWeek);
  // Simulacro y activacion de una competicion: el WOD es el foco y la barra va tecnica y ligera.
  if (comp?.technicalLight) dayEmphasis = 'metcon';
  if (testDayFocus) dayEmphasis = 'mixto';
  // La PRIMERA semana del macrociclo va siempre completa (fuerza + WOD cada dia de entreno), aunque
  // caiga en Acumulacion (donde `resolveDayEmphasis` normalmente deja dias de solo barra). Un coach
  // real abre un bloque con una "forma de salida": una lectura base de fuerza Y de condicion fisica,
  // para tener contra que medir el progreso. Recortar dominios por dia desde el dia 1 deja media
  // semana sin metcon y sin referencia. A partir de la semana 2 la periodizacion actua normal.
  if (weeksSinceStart(macro.startDate, date) === 0) dayEmphasis = 'mixto';
  // El dia de solo fuerza lo es siempre (tambien la primera semana y en taper), salvo un test de maximos, que ya es mixto.
  if (strengthOnlyDay && !testDayFocus) dayEmphasis = 'fuerza';
  if (levelTest || temporada) dayEmphasis = 'mixto';
  // Esqueleto fijo: warm up + fuerza + WOD + oly TODOS los días de entreno. El énfasis del día ya no
  // quita bloques; en los días de "afinar" de la fase pico (antes 'metcon' = sin barra) la fuerza y
  // el oly siguen, pero en TÉCNICO-LIGERO (menos series, ~85% de carga) y con el WOD como prioridad.
  // Un día de test de 1RM o de retest de benchmark nunca es ligero.
  // En un día de test la fuerza y el oly van ligeros (y sin accesorio), para llegar al test y que las marcas sean comparables.
  const technicalLight = !temporada && ((dayEmphasis === 'metcon' && !testDayFocus) || Boolean(levelTest));

  const n = profile.trainingDaysPerWeek;
  const idx = dayPlan.trainingDayIndex;
  // Bloques secundarios por días fijos del microciclo (ver *_DAY_INDICES). Skill: 2 días no
  // consecutivos. Accesorios: 2 días de menor carga (no en un día ligero, que ya prioriza el WOD).
  // Core: hasta 3 días no consecutivos, puede solaparse con skill/accesorios. Brazos: 2º día de
  // accesorios cuando no hay día de recuperación (calendarios de 3-5 días).
  // En la temporada la gimnasia, los accesorios y el core vienen escritos en el plan (ver `temporada2027.ts`).
  const skillToday = !temporada && SKILL_DAY_INDICES[n].includes(idx);
  // Con el split semanal cada dia de fuerza ya lleva su complemento (A2), asi que el bloque de accesorios completo
  // queda para el ultimo dia de entreno de la semana (el sabado de 6 dias, que sigue como antes).
  const accessoryDays = weeklySplit ? [n - 1] : ACCESSORY_DAY_INDICES[n];
  const accessoryToday = !technicalLight && !temporada && accessoryDays.includes(idx);
  const coreToday = !levelTest && !temporada && CORE_DAY_INDICES[n].includes(idx);
  const armsToday = accessoryToday && n < 6 && idx === accessoryDays[accessoryDays.length - 1];

  // Control de dosis por acumulación: si hoy caen varios bloques secundarios, se recortan un poco el
  // WOD y las series de fuerza para que la sesión no se dispare de duración (el core cuenta a medias).
  const secondaryLoad =
    (skillToday ? 1 : 0) + (accessoryToday ? 1 : 0) + (coreToday ? 0.5 : 0) + (armsToday ? 0.5 : 0);
  // Sin WOD ni oly en el dia de solo fuerza no hay nada que recortar: la barra tiene todo el volumen.
  const crowdTrim = strengthOnlyDay ? 1 : secondaryLoad >= 2 ? 0.85 : secondaryLoad >= 1.5 ? 0.92 : 1;

  // Dosis del WOD y de fuerza/oly tras el recorte por acumulación; en día ligero, además, fuerza y
  // oly bajan fuerte y el WOD sube (es el foco de ese día).
  const wodDoseBase: DayDose = technicalLight
    ? { ...dayDose, wodVolume: clampDose(dayDose.wodVolume * 1.12, 0.72, 1.35) }
    : { ...dayDose, wodVolume: clampDose(dayDose.wodVolume * crowdTrim, 0.6, 1.3) };
  const strengthOlyDoseBase: DayDose = technicalLight
    ? {
        ...dayDose,
        strengthSets: clampDose(dayDose.strengthSets * 0.55, 0.4, 1.18),
        strengthLoad: clampDose(dayDose.strengthLoad * 0.85, 0.75, 1.07),
        dayIntensity: 'baja',
      }
    : { ...dayDose, strengthSets: clampDose(dayDose.strengthSets * crowdTrim, 0.6, 1.18) };
  // Semáforo: un día ámbar recorta series de fuerza y volumen del WOD; uno verde da permiso para apretar algo más en el WOD
  // (no en descarga, ni cerca de una competición). Un día de test de máximos no se toca: ya tiene su propia regla (aplazar).
  // Agujetas FUERTES en la zona del patrón de fuerza de hoy: una serie menos (como un día ámbar, sin sumarse a él); el WOD, además,
  // evita esos patrones (ver `excludePatterns` más abajo).
  const soreStrong = soreStrongPatterns(soreZonesToday);
  const soreCut = temporada
    ? !temporada.isTest && temporada.strength.some((l) => soreStrong.has(getMovementById(l.movementId)!.pattern))
    : !testDayFocus && plannedPattern !== null && soreStrong.has(plannedPattern);
  const amberToday = light?.color === 'ambar' && !testDayFocus;
  const greenPush = light?.color === 'verde' && !light.choice && !testDayFocus && !comp && week !== 4;
  const wodDoseSoft: DayDose = amberToday
    ? { ...wodDoseBase, wodVolume: clampDose(wodDoseBase.wodVolume * AMBER_WOD_VOLUME, 0.5, 1.3) }
    : greenPush
      ? { ...wodDoseBase, wodVolume: clampDose(wodDoseBase.wodVolume * GREEN_WOD_VOLUME, 0.6, 1.3) }
      : wodDoseBase;
  const strengthOlyDoseSoft: DayDose =
    amberToday || soreCut
      ? { ...strengthOlyDoseBase, strengthSets: clampDose(strengthOlyDoseBase.strengthSets * AMBER_STRENGTH_SETS, 0.4, 1.18) }
      : strengthOlyDoseBase;

  // Dureza que ha pedido el atleta para hoy (ver `engine/hardness.ts`): lejos de la competición y fuera de la descarga sube el volumen
  // (series y rondas); con competición cerca o en descarga sube la carga y deja el volumen igual. No en un test de máximos, la
  // activación, el simulacro ni la víspera: ahí no se ofrece. Un día técnico-ligero (solo metcon) sí admite subirlo: el WOD es el foco.
  // Va DESPUÉS del semáforo: lo pedido manda sobre el recorte ámbar.
  const requestedHardness: HardnessLevel =
    profile.hardness?.[dateIso] && !testDayFocus && !levelTest && !temporada?.isTest && !comp?.recoverySession && !comp?.simulacro && comp?.phase !== 'activacion' ? profile.hardness[dateIso] : 0;
  const hardMode = hardnessMode({ competition: Boolean(comp), week });
  const hardVolume = requestedHardness > 0 && hardMode === 'volume';
  const hardIntensity = requestedHardness > 0 && hardMode === 'intensity';
  const wodDose: DayDose = hardVolume
    ? { ...wodDoseSoft, wodVolume: clampDose(wodDoseSoft.wodVolume * HARDNESS_WOD_VOLUME[requestedHardness], 0.6, 1.6) }
    : wodDoseSoft;
  const strengthOlyDose: DayDose = hardVolume
    ? { ...strengthOlyDoseSoft, strengthSets: clampDose(strengthOlyDoseSoft.strengthSets * HARDNESS_SETS[requestedHardness], 0.4, 2) }
    : hardIntensity
      ? { ...strengthOlyDoseSoft, hardLoad: HARDNESS_LOAD[requestedHardness] }
      : strengthOlyDoseSoft;
  const hardOlySets = hardVolume ? HARDNESS_OLY_SETS[requestedHardness] : 0;

  // Movimiento de fuerza/oly bloqueado para hoy por la planificacion semanal (ver
  // AthleteProfile.weeklyLocks / planWeekLocks) — si no hay bloqueo para esta fecha, undefined, y
  // buildStrengthBlock/buildOlyBlock deciden como siempre.
  // Un bloqueo planificado con el otro modo de reparto (split semanal vs adaptativo) es viejo: no manda, y la
  // semana se re-planifica en cuanto se pueda (ver `resolveWeekLocks`).
  const storedLock = profile.weeklyLocks?.[dateIso];
  const weekLock = storedLock && Boolean(storedLock.split) === weeklySplit ? storedLock : undefined;

  // Autorregulacion del WOD: mismas señales que fuerza/oly, solo hacia abajo (ver getWodLoadFactor).
  // Con la dureza en modo intensidad (competición cerca o descarga) las cargas del WOD suben un poco.
  const wodLoadFactor =
    getWodLoadFactor(
      combineAutoregFactors(
        getAutoregFactor(acwrZone),
        getRpeAutoregFactor(history, date, responseProfile.rpe.reliability).factor,
        getReadinessFactor(readinessCheck).factor,
        clampResponseBias(responseProfile.rpe.bias),
      ),
      Math.min(strengthRampFactor, olyRampFactor),
    ) * (hardIntensity ? HARDNESS_LOAD[requestedHardness] : 1);

  // Dia de doble WOD (ver `doubleWodSlot`): solo acondicionamiento, dos piezas.
  //  - Hoy tiene que ser posible: sin descarga, ACWR alto, poca disponibilidad, test, taper ni rampa de
  //    vuelta, y no en la primera semana del macrociclo (que va siempre completa). Este veto de
  //    seguridad manda SIEMPRE, tambien sobre el bloqueo: si no se cumple, el dia es el normal.
  //  - Con la semana planificada manda el bloqueo: solo es doble el dia que se planifico como doble, y un
  //    dia planificado como normal no pasa a doble despues (nada cambia a mitad de semana). Sin bloqueo
  //    para esta fecha (vista previa, semana aun sin planificar) decide el estado de hoy.
  // Al PLANIFICAR la semana (`planningPass`) solo cuenta lo estructural: las sesiones de los dias anteriores son
  // simuladas (RPE 7, 60 min) y su carga aguda inventada dispararia un ACWR alto que no existe — el veto por
  // estado real (descarga, ACWR, disponibilidad) se aplica el dia de verdad, no al decidir la estructura.
  const doubleStructuralOk = isDoubleSlotToday && !testDayFocus && !isTaper && !comp?.noDouble && !wodRampActive && weeksSinceStart(macro.startDate, date) > 0;
  const doubleSafeToday = !deloadReason && acwrZone !== 'alta' && (!getReadinessFactor(readinessCheck).isLow || fullByChoice) && light?.color !== 'ambar';
  const doubleAllowedToday = doubleStructuralOk && (planningPass || doubleSafeToday);
  const doublePlanned = weekLock?.doubleDecided ? weekLock.doubleWod === true : true;
  if (doubleAllowedToday && doublePlanned) {
    return buildDoubleWodDay({
      macroId: macro.id,
      dateIso,
      date,
      week,
      phaseProgress,
      profile,
      goals,
      history,
      recentIds,
      excludePatterns: new Set([...avoidedPatterns, ...fatiguedPatterns, ...soreStrong]),
      avoidedPatterns,
      dayPlan,
      responseProfile,
      plannedEnergy,
      plannedDomain,
      dayDose,
      wodLoadFactor,
      coreToday,
      acwrZone,
      olyRampFactor,
      readinessCheck,
      painReintro,
      patternFatigue,
      olyDose: strengthOlyDose,
    });
  }

  // Temporada: series y porcentajes del plan; solo cuentan las molestias, la vuelta progresiva y el ajuste de series del día.
  // Lo que la temporada aprende de tus kilos: aflojar lo que no sale y subir un poco lo que sale limpio.
  const seasonEased = new Set<string>();
  const easeOf = (movementId: string, pct: number): number => {
    const movement = getMovementById(movementId)!;
    const key = resolveStrengthPRKey(movement) ?? resolveOlyPRKey(movement);
    if (!key) return 1;
    let factor = seasonLiftFactor(profile.progressionLog, key, profile.prLog, dateIso, profile.progressionSettings);
    // Subir: nunca en descarga ni por encima del 92 % de tu 1RM.
    if (factor > 1) factor = temporada?.week.soft ? 1 : Math.min(factor, Math.max(1, SEASON_TOP_PCT / pct));
    const change = Math.round(Math.abs(factor - 1) * 1000) / 10;
    if (factor < 1) seasonEased.add(`${movement.name}: hoy un ${change} % menos que lo escrito, porque las dos últimas veces no salió.`);
    if (factor > 1) seasonEased.add(`${movement.name}: hoy un ${change} % más que lo escrito, porque lo vienes sacando limpio.`);
    return factor;
  };
  const seasonCtx = (pattern: MovementPattern, ramp: number, ease = 1) => ({
    prs: profile.prs,
    loadFactor: getPainReintroFactor(painReintro, [pattern]) * ramp * ease * (hardIntensity ? HARDNESS_LOAD[requestedHardness] : 1),
    setsDelta: (amberToday || soreCut ? -1 : 0) + (hardVolume ? requestedHardness : 0),
  });
  const seasonLifts = temporada?.strength.filter((l) => !avoidsMovement(avoidedPatterns, getMovementById(l.movementId)!)) ?? [];
  const seasonSkipped = (temporada?.strength.length ?? 0) - seasonLifts.length;
  const buildSeasonStrength = (): ReturnType<typeof buildStrengthBlock> => {
    const blocks = seasonLifts.map((l) => temporadaStrengthBlock(l, seasonCtx(getMovementById(l.movementId)!.pattern, strengthRampFactor, l.max ? 1 : easeOf(l.movementId, l.pct))));
    const main = seasonLifts[0];
    const pattern = main ? getMovementById(main.movementId)!.pattern : dayPlan.strengthPattern;
    // Sin superserie añadida: el plan ya trae escritos los accesorios que la compensan.
    return {
      blocks,
      pattern,
      reasons: seasonSkipped > 0 ? ['Con tu molestia, hoy no se busca ese máximo.'] : [],
    };
  };
  // Si la molestia quita el levantamiento del día, el coach elige otro como siempre (en un día de tests, no).
  const seasonStrength = temporada && (temporada.isTest || seasonSkipped === 0) ? buildSeasonStrength() : null;
  const strengthResult = seasonStrength ?? buildStrengthBlock(
    dayPlan,
    week,
    profile.prs,
    recentIds,
    goals,
    acwrZone,
    acwrResult.coldStart,
    testDayFocus === 'strength',
    history,
    avoidedPatterns,
    strengthRampFactor,
    profile.variantPrs,
    readinessCheck,
    date,
    profile.trainingDaysPerWeek,
    imbalanceBias,
    painReintro,
    patternFatigue,
    responseProfile,
    plannedPattern,
    strengthOlyDose,
    weekLock?.strengthMovementId,
    weeklySplit
      ? {
          complement: technicalLight
            ? undefined
            : { dose: strengthOlyDose, loadCtx: { prs: profile.prs, bodyweightKg: latestBodyweightKg(profile.bodyweightLog), loadFactor: wodLoadFactor } },
        }
      : undefined,
  );
  const { blocks: strengthBlock, pattern: trainedStrengthPattern, reasons: strengthReasons } = strengthResult;

  const buildSeasonOly = (): SessionBlockResult[] => {
    if (!temporada || temporada.oly.length === 0) return [];
    const work = temporada.oly.flatMap((o) => {
      const ctx = seasonCtx('olyLift', olyRampFactor, o.max ? 1 : easeOf(o.movementId, o.pct));
      const complex = temporadaComplex(o);
      // Un complejo con algún paso que toque la molestia se cambia por las series sueltas del levantamiento.
      return complex && complex.steps.every((s) => !avoidsMovement(avoidedPatterns, getMovementById(s.movementId)!))
        ? temporadaComplexBlocks(o, complex, ctx, (id) => getMovementById(id)?.name ?? id)
        : [temporadaOlyBlock(o, ctx)];
    });
    return [...temporadaOlyPrep(temporada.oly[0], !temporada.olyFirst), ...work];
  };
  const seasonOly = temporada
    ? temporada.oly.length > 0 && avoidedPatterns.has('olyLift')
      ? { blocks: [] as SessionBlockResult[], reasons: ['Oly saltado hoy — tienes un aviso de molestia activo que afecta a hombro o cadera.'] }
      : { blocks: buildSeasonOly(), reasons: [] as string[] }
    : null;
  const { blocks: olyBlock, reasons: olyReasons } = seasonOly ?? (strengthOnlyDay ? { blocks: [] as SessionBlockResult[], reasons: [] as string[] } : buildOlyBlock(
    dayPlan,
    week,
    profile.prs,
    recentIds,
    goals,
    acwrZone,
    acwrResult.coldStart,
    testDayFocus === 'oly',
    history,
    avoidedPatterns,
    olyRampFactor,
    profile.variantPrs,
    readinessCheck,
    date,
    imbalanceBias,
    painReintro,
    patternFatigue,
    responseProfile,
    plannedFamily,
    // Viernes del split (peso muerto pesado + WOD + oly): el oly va en tecnico-ligero para no apilar fatiga.
    weeklySplit && n === 6 && idx === DOUBLE_WOD_FRIDAY_IDX && !testDayFocus
      ? { ...strengthOlyDose, strengthLoad: clampDose(strengthOlyDose.strengthLoad * 0.9, 0.75, 1.07) }
      : strengthOlyDose,
    plannedOlyCombined,
    weekLock?.olyMovementId,
    // Olas = más series: no con competición cerca (pico o taper), ni en día ligero, ámbar o con agujetas fuertes.
    !comp && !technicalLight && !amberToday && !soreCut,
    // Complejo: el primer día de cada familia de la semana, con las mismas reglas que las olas (más series = no con competición cerca,
    // ni en día ligero, ámbar o con agujetas fuertes) y sin un movimiento de oly bloqueado por la planificación semanal.
    plannedOlyComplex && !comp && !technicalLight && !amberToday && !soreCut
      ? buildComplexPool(profile.customComplexes, profile.complexPrefs)
      : null,
    weekLock?.olyComplexId,
    hardOlySets,
    isDoubleSlotToday ? false : microPlan.olyJerk?.[dayPlan.trainingDayIndex] ?? false,
  ));

  // El accesorio se decide ANTES que el WOD: no depende de el, y asi el WOD (que si es flexible; el
  // accesorio suele venir bloqueado por la semana) puede evitar solapar con el tiron/empuje/pierna que
  // el accesorio ya va a cargar. No debe repetir el movimiento que haya salido como A2 de fuerza.
  const accessoryExclude = new Set([...recentIds, ...strengthBlock.map((b) => b.movementId)]);
  // Lo de la fuerza de hoy no se repite después, ni con otro nombre.
  const liftedToday = withSameExercise(strengthBlock.map((b) => b.movementId));
  // El patron con margen del diagnostico refuerza el accesorio dos dias a la semana (los dias de entreno impares).
  const emphasisAccessoryRole = emphasisNow?.pattern && accessoryToday && dayPlan.trainingDayIndex % 2 === 1 ? ACCESSORY_ROLE_FOR_PATTERN[emphasisNow.pattern] : undefined;
  // Temporada: los accesorios y el core escritos para hoy; en ámbar, solo los dos primeros.
  const seasonAccessory = temporada
    ? temporadaAccessoryBlocks(
        temporada.accessory
          .filter((a) => !avoidsMovement(avoidedPatterns, getMovementById(a.movementId)!))
          .slice(0, amberToday ? 2 : undefined),
        (id) => suggestAccessoryLoadKg(id, { prs: profile.prs, bodyweightKg: latestBodyweightKg(profile.bodyweightLog), week, loadFactor: 1, doseLoad: 1 }),
      )
    : null;
  const accessoryWork = seasonAccessory ?? (accessoryToday
    ? buildAccessoryBlock(
        trainedStrengthPattern,
        accessoryExclude,
        avoidedPatterns,
        dayDose,
        week,
        history,
        leastTrainedFamily(microPlan.strengthPattern),
        armsToday ? 1 : amberToday ? AMBER_MAX_SUPERSETS : 2,
        weekLock?.accessoryMovements,
        { prs: profile.prs, bodyweightKg: latestBodyweightKg(profile.bodyweightLog), loadFactor: wodLoadFactor },
        soreRoleLevels(soreZonesToday),
        emphasisAccessoryRole,
        liftedToday,
      )
    : []);
  const wodKindOut: { kind?: WodFormatKind; reasons?: string[]; lockSkipped?: boolean } = { reasons: [] };
  // Temporada: cada día tiene fijado su WOD real. Los tests mandan.
  const seasonPain = new Set([...avoidedPatterns, ...soreStrong]);
  // En la semana de tests solo hay WOD los días que el WOD es el test.
  const wodBlockRaw = strengthOnlyDay || (temporada?.isTest && !seasonTest) ? [] : withWodVariant(macro.id, dateIso, () => {
    // «Otro WOD» pasa a otro que cumple las mismas reglas de la temporada.
    const seasonWod =
      temporada && !temporada.isTest && !levelTest
        ? serveSeasonPick(dateIso, temporada.week.n, seasonPain, wodVariant, {
            prs: profile.prs,
            bodyweightKg: latestBodyweightKg(profile.bodyweightLog),
            loadFactor: wodLoadFactor,
            effortNote: '',
            paceCue: (plannedEnergy ? resolveEnergySystemPlan(plannedEnergy) : resolveEnergySystem(week)).paceCue,
          })
        : null;
    if (seasonWod) {
      wodKindOut.kind = 'library';
      wodKindOut.reasons?.push(...seasonWod.reasons);
      return seasonWod.blocks;
    }
    return buildWodBlock(
    dayPlan,
    week,
    profile.trainingDaysPerWeek,
    recentIds,
    new Set([trainedStrengthPattern, ...avoidedPatterns, ...fatiguedPatterns, ...soreStrong]),
    goals,
    isTaper,
    history,
    wodRampActive,
    profile.prs,
    responseProfile,
    dayEmphasis,
    plannedEnergy,
    wodDose,
    latestBodyweightKg(profile.bodyweightLog),
    weekLock?.wodBenchmarkId,
    wodLoadFactor,
    wodKindOut,
    plannedDomain,
    interferingPatterns(accessoryWork),
    {
      painAvoided: avoidedPatterns,
      allowedSources: profile.wodSources,
      competition: comp ? { maxMinutes: comp.maxWodMinutes, simulacro: comp.simulacro, noTests: comp.noTests } : undefined,
      levelTest: levelTest && levelTestNote ? { wod: levelTest.wod, note: levelTestNote } : undefined,
    },
    );
  });
  const wodBlock = wodKindOut.kind ? wodBlockRaw.map((b) => ({ ...b, wodKind: wodKindOut.kind })) : wodBlockRaw;
  const armsWork = armsToday ? buildArmsBlock(avoidedPatterns) : [];
  const coreWork = coreToday
    ? buildCoreBlock(
        trainedStrengthPattern,
        // El core tampoco repite ningun movimiento que ya haya salido hoy en el WOD (toes-to-bar, sit-ups…).
        new Set([
          ...accessoryExclude,
          ...accessoryWork.map((b) => b.movementId),
          ...armsWork.map((b) => b.movementId),
          ...wodBlock.map((b) => b.movementId),
        ]),
        avoidedPatterns,
        undefined,
        liftedToday,
      )
    : [];
  // Temporada: GHD los lunes y muscle-ups los martes, en una pieza corta aparte con su propia dosis (no en descargas ni en la puesta a punto).
  const gymId = temporada ? seasonGymFor(dateIso) : undefined;
  const gymWork: SessionBlockResult[] =
    gymId && GYM_DOSES[gymId] && !avoidsMovement(new Set([...avoidedPatterns, ...soreStrong]), getMovementById(gymId)!)
      ? [{ block: 'accessory', movementId: gymId, ...gymPiece(gymId, seasonGymDose(history, gymId, dateIso)) }]
      : [];
  const accessoryBlock = [...gymWork, ...accessoryWork, ...armsWork, ...coreWork];
  // Skill = peso corporal: no hay kg que recortar en la vuelta progresiva, asi que en su primera semana
  // (factor < 0.8) los patrones que vuelven se siguen evitando — un pistol o una comba al dia siguiente de
  // caducar el aviso de rodilla no es una "carga al 60%".
  const skillAvoided = new Set<MovementPattern>(avoidedPatterns);
  for (const [pattern, factor] of painReintro) if (factor < SKILL_REINTRO_MIN_FACTOR) skillAvoided.add(pattern);
  const skillBlock = temporada?.gymTest
    ? temporadaGymTestBlocks().filter((b) => !avoidsMovement(skillAvoided, getMovementById(b.movementId)!))
    : temporada
    ? temporada.skills.flatMap((skill) =>
        skillEntriesOf(
          profile.skillFocus,
          skill,
          dateIso,
          (id) => avoidsMovement(skillAvoided, getMovementById(id)!),
          Boolean(temporada.lightSkills),
          'Unos 10 minutos, fresco y antes de la barra.',
        ),
      )
    : skillToday
    ? buildSkillBlock(history, goals, skillAvoided, date, { settings: profile.skillFocus, slot: skillSlotOf(n, idx), thursday: getWeekdayIndex(date) === 3 })
    : [];
  // El especifico del WOD se calienta con los movimientos reales de hoy (rampa progresiva), no con
  // estiramientos genericos — ver `buildWarmupBlock`. En dia de benchmark el WOD es una pieza unica
  // conocida, asi que no hay rampa y cae al calentamiento clasico.
  const wodRamp = wodRampOf(wodBlock);
  const { warmupBlock, wodWarmup } = temporada
    ? buildSeasonWarmup(trainedStrengthPattern, recentIds, wodRamp, avoidedPatterns, prehab)
    : { warmupBlock: buildWarmupBlock(trainedStrengthPattern, recentIds, wodRamp, avoidedPatterns, prehab), wodWarmup: [] as SessionBlockResult[] };
  const cooldownBlock = buildCooldownBlock(trainedStrengthPattern, recentIds, avoidedPatterns);

  // Mismos fragmentos ya visibles en cada bloque, deduplicados (fuerza y oly casi siempre comparten
  // el mismo texto de autorregulacion/rampa, ya que salen de la misma senal) — resumen "por que hoy
  // es asi" para no tener que leer bloque a bloque para enterarte. El deload va primero por ser el
  // motivo de mayor peso cuando aplica. Ver DailySession.coachReasons.
  const deloadNote = deloadReason ? DELOAD_REASON_NOTE[deloadReason] : undefined;
  const levelTestReason = levelTest
    ? `Hoy toca test de ${testName(levelTest.key)}: es el WOD del día y va antes de la barra; la fuerza y el oly van ligeros y sin accesorio.`
    : testDue && testPostpone
      ? `El test de ${testName(testDue.key)} se aplaza porque ${POSTPONE_TEXT[testPostpone]}.`
      : undefined;
  const emphasisNote = levelTest
    ? undefined
    : dayEmphasis === 'fuerza'
      ? strengthOnlyDay
        ? 'Sábado de solo fuerza: fuerza, accesorio y skill, sin WOD ni oly — el sábado lo dejas para lo de equipo. El viernes ya llevó el doble WOD y el oly.'
        : 'Hoy es día de fuerza — el WOD es corto y de bajo impacto, la prioridad está en la barra.'
      : technicalLight
        ? 'Semana pico: hoy la fuerza y el oly van en técnico-ligero (menos series, carga contenida) y el WOD manda — llegas fresco a los tests y a los metcons largos. Si te encuentras fuerte, puedes subir la carga desde la edición de la sesión.'
        : dayEmphasis === 'metcon'
          ? 'Hoy el foco es el metcon: fuerza y oly presentes pero cortos, el WOD algo más largo.'
          : undefined;
  const crowdTrimNote =
    crowdTrim < 1
      ? `Hoy hay ${[skillToday ? 'skill' : null, accessoryToday ? 'accesorios' : null, coreToday ? 'core' : null]
          .filter(Boolean)
          .join(' + ')} además de lo principal — recortamos un poco el WOD y las series de fuerza para que la sesión no se alargue.`
      : undefined;
  const energyReason = strengthOnlyDay ? undefined : (plannedEnergy ? resolveEnergySystemPlan(plannedEnergy) : resolveEnergySystem(week)).note;
  // Progresion dentro del bloque + onda de intensidad del dia (ver `resolveWeekProgression` / `planDayIntensity`).
  const progressionNote = weekProg.note || undefined;
  const intensityNote =
    dayIntensity === 'alta'
      ? 'Día fuerte de la semana — aquí empujas.'
      : dayIntensity === 'baja'
        ? 'Día suave de la semana — menos volumen para asimilar.'
        : undefined;
  // El sistema energetico del dia solo se atribuye cuando el WOD es de verdad el WOD rotativo — en
  // un dia de benchmark (dia 0, o testeo extra de pico/objetivo) el estimulo lo manda el benchmark,
  // no la rotacion de fase, asi que no cuenta para el reparto de dominios del Dashboard.
  const wodIsBenchmark = wodBlock.some((b) => b.movementId.startsWith('benchmark:'));

  // Decisiones del coach que se adaptan a ti hoy y que antes solo se intuian dentro de las notas.
  // Semana planificada: solo se anuncia si el bloqueo se aplico de verdad (un movimiento contraindicado
  // por un aviso de dolor se decide normal y no cuenta).
  const lockedNames = [
    weekLock?.strengthMovementId && strengthBlock.some((b) => b.block === 'strength' && b.movementId === weekLock.strengthMovementId)
      ? getMovementById(weekLock.strengthMovementId)?.name
      : undefined,
    weekLock?.olyMovementId && olyBlock.some((b) => b.block === 'oly' && b.movementId === weekLock.olyMovementId)
      ? getMovementById(weekLock.olyMovementId)?.name
      : undefined,
  ].filter((n): n is string => Boolean(n));
  const lockReason = lockedNames.length
    ? `Tu semana está planificada: ${lockedNames.join(' y ')} lo fijó el coach al planificarla — el movimiento no cambia, solo la carga según cómo estés.`
    : undefined;
  const wodLoadReason =
    !wodIsBenchmark && wodLoadFactor < 0.98
      ? `Cargas del WOD ~${Math.round((1 - wodLoadFactor) * 100)}% por debajo del Rx habitual hoy (fatiga acumulada / poca energía): mejor mover ligero y rápido que pesado y roto.`
      : undefined;
  const activePainFlags = getActivePainFlags(profile.painFlags, dateIso);
  const painWodReason =
    activePainFlags.length > 0
      ? `Tienes un aviso de molestia activo (${[...new Set(activePainFlags.map((f) => PAIN_AREA_LABEL[f.area].toLowerCase()))].join(', ')}): el WOD y el calentamiento evitan los movimientos de esa zona.`
      : undefined;
  const wodTargetForReason = wodBlock.find((b) => b.wodTarget?.calibration !== undefined)?.wodTarget;
  const accessoryFamilyReason =
    accessoryWork.length > 0 && !temporada
      ? `El accesorio complementa lo que menos has trabajado esta semana: ${STRENGTH_FAMILY_LABEL[leastTrainedFamily(microPlan.strengthPattern)]}.`
      : undefined;
  const accessoryLoadReason = accessoryWork.some((b) => b.loadKg !== undefined)
    ? 'Las cargas del accesorio son una guía calculada desde tus PRs y tu peso corporal — ajústalas a que te dejen la reserva indicada.'
    : undefined;
  const weakPointAccessoryReason = accessoryWork.some((b) => b.notes?.includes('Rol reforzado hoy'))
    ? 'Accesorio reforzado en tu punto débil: ese patrón va flojo en tu historial de PRs.'
    : undefined;
  const lightNote = light ? lightReason(light, { push: greenPush, hasAccessory: accessoryWork.length > 0 }) : undefined;
  const soreNote =
    soreStrongPatterns(readinessCheck?.soreZones).size > 0
      ? `Agujetas fuertes hoy: el WOD evita los movimientos que cargan esa zona${soreCut && !amberToday ? ' y la fuerza lleva una serie menos' : ''}.`
      : undefined;
  const legsNote = legsFatigue
    ? `Ayer ${legsFatigue.what}: hoy el WOD evita sentadillas, zancadas, saltos e impacto${soreCut && !amberToday ? ' y la fuerza lleva una serie menos' : ''}.`
    : undefined;
  const coachReasons = Array.from(
    new Set([
      ...(temporada ? [temporadaReason(temporada, TEMPORADA_BLOCK_LABEL[temporada.week.block]), ...seasonEased] : []),
      ...(legsNote ? [legsNote] : []),
      // La recuperación del pulso lleva unas medidas por debajo: solo informa, no cambia la dosis.
      ...(planningPass ? [] : [recoveryTrendReason(recoveryTrend(profile.wodHeartLog, dateIso))].filter((x): x is string => Boolean(x))),
      ...collectReasons(
        !temporada ? levelTestReason : levelTest && !temporada.isTest ? `Hoy toca test de ${testName(levelTest.key)}: es el WOD del día.` : testPostpone ? levelTestReason : undefined,
        lightNote,
        soreNote,
        deloadNote,
        temporada ? undefined : emphasisNote,
        temporada ? undefined : crowdTrimNote,
        temporada ? undefined : progressionNote,
        requestedHardness > 0
          ? `Dureza +${requestedHardness} porque lo pediste: ${hardMode === 'volume' ? 'más series y rondas' : 'más carga con el mismo volumen'}.`
          : undefined,
        temporada ? undefined : intensityNote,
        energyReason,
        temporada ? undefined : lockReason,
        ...strengthReasons,
        ...olyReasons,
        ...(wodKindOut.reasons ?? []),
        painWodReason,
        wodLoadReason,
        wodTargetForReason ? calibrationReason(wodTargetForReason) : undefined,
        accessoryFamilyReason,
        weakPointAccessoryReason,
        accessoryLoadReason,
      ),
    ]),
  );

  // En la temporada la fuerza y el oly no se inclinan: no se anuncia un énfasis que no cambia el plan.
  const profileEmphasis = emphasisNow && !temporada
    ? sessionEmphasis(profile, dateIso, {
        strengthPattern: trainedStrengthPattern,
        energySystem: wodIsBenchmark || strengthOnlyDay ? null : plannedEnergy,
        wodDomain: wodIsBenchmark || strengthOnlyDay ? null : plannedDomain,
        olyFamily: plannedFamily,
        accessoryReinforced: Boolean(emphasisAccessoryRole) && accessoryWork.length > 0,
      })
    : null;

  return {
    date: dateIso,
    mesocycleWeek: week,
    isRestDay: false,
    blocks: [
      ...warmupBlock,
      // En la temporada el orden lo marca el plan: la gimnasia al principio, el calentamiento del WOD justo antes de él y el oly
      // después, salvo en el día pesado del pico y en los tests.
      ...(temporada
        ? [
            ...skillBlock,
            ...(temporada.olyFirst ? [...olyBlock, ...strengthBlock] : strengthBlock),
            ...wodWarmup,
            ...wodBlock,
            ...(temporada.olyFirst ? [] : olyBlock),
          ]
        : [...(levelTest ? [...wodBlock, ...strengthBlock] : [...strengthBlock, ...wodBlock]), ...olyBlock]),
      ...accessoryBlock,
      ...(temporada ? [] : skillBlock),
      ...cooldownBlock,
    ],
    ...(planLabel ? { planLabel } : {}),
    ...(levelTest ? { levelTest: { key: levelTest.key } } : {}),
    ...(testDue && testPostpone ? { levelTestPostponed: { key: testDue.key, reason: testPostpone } } : {}),
    ...(profileEmphasis ? { profileEmphasis } : {}),
    ...(light ? { dayLight: light } : {}),
    ...(requestedHardness === 1 || requestedHardness === 2 ? { hardness: requestedHardness, hardnessMode: hardMode } : {}),
    ...(soreCut && !amberToday ? { soreStrengthCut: true } : {}),
    deloadReason,
    deloadNote,
    dayEmphasis: dayEmphasis === 'mixto' ? undefined : dayEmphasis,
    // Planificado como doble pero hoy no se pudo (veto de seguridad): dia normal a proposito.
    ...(weekLock?.doubleWod ? { doubleWodSkipped: true } : {}),
    // El benchmark bloqueado para hoy choca con un aviso de molestia y se sirvio otro WOD: no es un desacuerdo con el bloqueo.
    ...(wodKindOut.lockSkipped ? { wodLockSkipped: true } : {}),
    coachReasons: coachReasons.length > 0 ? coachReasons : undefined,
    energySystem: wodIsBenchmark || strengthOnlyDay ? undefined : plannedEnergy ?? undefined,
    dayIntensity: dayIntensity === 'media' ? undefined : dayIntensity,
    phaseWeekInPhase: phaseProgress.weekInPhase,
    phaseLengthWeeks: phaseProgress.phaseLengthWeeks,
  };
}

/** Bloques de una sesion "estilo mantenimiento": sin cargas de PR ni periodizacion, con o sin recuperacion. */
function buildMaintenanceStyleBlocks(
  dayPlan: DayPlan,
  history: SessionHistoryEntry[],
  recentIds: Set<string>,
  isRecovery: boolean,
  avoidedPatterns: Set<MovementPattern>,
  wodRampActive: boolean,
): SessionBlockResult[] {
  const warmupBlock = buildWarmupBlock(dayPlan.strengthPattern, recentIds, null, avoidedPatterns);
  const wodBlock = isRecovery
    ? buildRecoveryWodBlock(recentIds, avoidedPatterns)
    : buildMaintenanceWodBlock(recentIds, avoidedPatterns, wodRampActive);
  const skillBlock = isRecovery ? buildRecoverySkillBlock(recentIds, avoidedPatterns) : buildSkillBlock(history, [], avoidedPatterns);
  const cooldownBlock = buildCooldownBlock(dayPlan.strengthPattern, recentIds, avoidedPatterns);
  return [...warmupBlock, ...wodBlock, ...skillBlock, ...cooldownBlock];
}

/**
 * Sesion de mantenimiento para dias fuera de cualquier macrociclo activo (ver `getActiveMacrocycle`):
 * sin cargas basadas en PRs ni periodizacion, pero con variedad real — la mayoria de los dias
 * llevan un WOD de mantenimiento (trifecta gimnastico/con carga/monoestructural) y solo 1 de cada
 * 4 aprox. es recuperacion activa pura, en vez de recuperacion todos los dias. Sirve para seguir
 * entrenando y registrando RPE (alimenta el ACWR) mientras no hay un macrociclo estructurado en marcha.
 */
export function generateOffSeasonSession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  date: Date = new Date(),
): DailySession {
  const dateIso = toLocalIsoDate(date);
  const dayPlan = getDayPlan(getWeekdayIndex(date), profile.trainingDaysPerWeek);

  if (!dayPlan.isTrainingDay) {
    return { date: dateIso, mesocycleWeek: 0, isRestDay: true, blocks: [] };
  }

  const recentIds = getRecentMovementIds(history);
  const avoidedPatterns = getAvoidedPatterns(profile.painFlags, dateIso);
  const wodRampActive = isWodRampActive(profile.intensityRamp, date);
  const blocks = buildMaintenanceStyleBlocks(dayPlan, history, recentIds, isMaintenanceRecoveryDay(), avoidedPatterns, wodRampActive);

  return { date: dateIso, mesocycleWeek: 0, isRestDay: false, blocks };
}

export type SessionOverrideType = 'recovery' | 'random';

const SESSION_OVERRIDE_LABEL: Record<SessionOverrideType, string> = {
  recovery: 'Recuperación (elegida)',
  random: 'WOD libre (elegido)',
};

/**
 * Sustituye deliberadamente la sesion de hoy por recuperacion o un WOD variado sin cargas de PR,
 * sea cual sea el dia real (dentro o fuera de macrociclo) — para cuando el atleta no tiene el dia
 * para lo programado y prefiere elegir. No reescribe la periodizacion: es solo el contenido de hoy.
 */
export function generateOverrideSession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  date: Date,
  type: SessionOverrideType,
): DailySession {
  const dateIso = toLocalIsoDate(date);
  const dayPlan = getDayPlan(getWeekdayIndex(date), profile.trainingDaysPerWeek);

  if (!dayPlan.isTrainingDay) {
    return { date: dateIso, mesocycleWeek: 0, isRestDay: true, blocks: [] };
  }

  const recentIds = getRecentMovementIds(history);
  const avoidedPatterns = getAvoidedPatterns(profile.painFlags, dateIso);
  const wodRampActive = isWodRampActive(profile.intensityRamp, date);
  // Determinista igual que `generateSessionForDate` — el tipo de override entra en la semilla para
  // que "propia" y "recuperación" del mismo día no salgan idénticas.
  const blocks = withSeededRng(`ovr:${type}:${dateIso}`, () =>
    buildMaintenanceStyleBlocks(dayPlan, history, recentIds, type === 'recovery', avoidedPatterns, wodRampActive),
  );

  return {
    date: dateIso,
    mesocycleWeek: 0,
    isRestDay: false,
    blocks,
    swapLabel: SESSION_OVERRIDE_LABEL[type],
  };
}

/**
 * Sesion de un dia bajo un StrengthProgram activo (ver [[getActiveStrengthProgram]]): un unico
 * levantamiento por dia de entreno (que levantamiento y con que esquema depende de la metodologia —
 * ver `resolveStrengthProgramDay`), sin wod/oly/skill/accessory salvo que el atleta los añada aparte
 * con `buildStrengthProgramWodAddition`. La autorregulacion (ACWR + RPE reciente) se sigue aplicando
 * igual que en el resto del motor — un programa de fuerza pura no es excusa para dejar de escuchar
 * al atleta.
 */
export function generateStrengthProgramSession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  program: StrengthProgram,
  date: Date = new Date(),
): DailySession {
  const dateIso = toLocalIsoDate(date);
  const dayPlan = getDayPlan(getWeekdayIndex(date), profile.trainingDaysPerWeek);

  if (!dayPlan.isTrainingDay) {
    return { date: dateIso, mesocycleWeek: 0, isRestDay: true, blocks: [] };
  }

  const acwrResult = computeAcwr(history, date);
  const rpeAutoreg = getRpeAutoregFactor(history, date);
  const readiness = getReadinessFactor(getReadinessCheckForDate(profile.readinessLog, dateIso));
  const strengthRampFactor = getRampFactor(profile.intensityRamp, 'strength', date);
  const autoregFactor = combineAutoregFactors(getAutoregFactor(acwrResult.zone), rpeAutoreg.factor, readiness.factor) * strengthRampFactor;
  const rampNote = strengthRampFactor < 1 ? ' Rampa de vuelta activa — carga reducida a propósito mientras coges ritmo de nuevo.' : '';
  const autoregNote = [getAutoregNote(acwrResult.zone, acwrResult.coldStart), rpeAutoreg.note, readiness.note].filter(Boolean).join(' ');

  // El ciclo de halterofilia prescribe varios levantamientos por dia (familia snatch, familia
  // clean/jerk, tiron, sentadilla), no uno solo — vive en su propio resolver en vez de forzarlo
  // dentro de `resolveStrengthProgramDay`, pensado para un unico levantamiento por dia.
  if (program.method === 'haltero') {
    const halteroDay = resolveHalteroDay(program, dayPlan, profile.prs, autoregFactor, date);
    if (!halteroDay) return generateOffSeasonSession(profile, history, date);

    const halteroBlocks: SessionBlockResult[] = halteroDay.lifts.map((lift) => ({
      block: lift.block,
      movementId: lift.movementId,
      sets: lift.sets,
      reps: lift.reps,
      loadKg: lift.loadKg,
      setPlan: lift.setPlan,
      format: lift.format,
      notes: `${lift.notes}${rampNote}${autoregNote ? ` ${autoregNote}` : ''}`,
    }));
    const primaryPattern = getMovementById(halteroDay.lifts[0].movementId)!.pattern;
    const recentIdsHaltero = getRecentMovementIds(history);
    const warmupHaltero = buildWarmupBlock(primaryPattern, recentIdsHaltero);
    const cooldownHaltero = buildCooldownBlock(primaryPattern, recentIdsHaltero);
    const coreHaltero = strengthProgramCore(
      primaryPattern,
      history,
      profile.painFlags,
      dateIso,
      halteroDay.lifts.some((l) => l.isMaxAttempt),
    );

    return {
      date: dateIso,
      mesocycleWeek: 0,
      isRestDay: false,
      blocks: [...warmupHaltero, ...burgenerBarbellPrep(halteroDay.lifts), ...halteroBlocks, ...coreHaltero, ...cooldownHaltero],
      strengthProgramLabel: `Ciclo Halterofilia · Semana ${halteroDay.weekNumber}/${HALTERO_TOTAL_WEEKS}`,
    };
  }

  // Mayhem Burgener (Ciclo 9 "base" / Ciclo 3 "tecnica" / Ciclo 4 "pico"): igual que haltero, varios
  // levantamientos por dia con formatos mixtos (escaleras, esquemas ciclicos, EMOM, complejos, olas,
  // "single en X min", MAX OUT). Ver `mayhemProgram.ts`.
  if (program.method === 'mayhem-base' || program.method === 'mayhem-tecnica' || program.method === 'mayhem-pico') {
    const mayhemSpec =
      program.method === 'mayhem-tecnica'
        ? { resolve: resolveMayhemTecnicaDay, name: 'Mayhem Técnica', total: MAYHEM_TECNICA_TOTAL_WEEKS }
        : program.method === 'mayhem-pico'
          ? { resolve: resolveMayhemPicoDay, name: 'Mayhem Pico', total: MAYHEM_PICO_TOTAL_WEEKS }
          : { resolve: resolveMayhemBaseDay, name: 'Mayhem Base', total: MAYHEM_BASE_TOTAL_WEEKS };
    const mayhemDay = mayhemSpec.resolve(program, dayPlan, profile.prs, autoregFactor, date);
    if (!mayhemDay) return generateOffSeasonSession(profile, history, date);

    const mayhemBlocks: SessionBlockResult[] = mayhemDay.lifts.map((lift) => ({
      block: lift.block,
      movementId: lift.movementId,
      sets: lift.sets,
      reps: lift.reps,
      loadKg: lift.loadKg,
      setPlan: lift.setPlan,
      format: lift.format,
      notes: `${lift.notes}${rampNote}${autoregNote ? ` ${autoregNote}` : ''}`,
    }));
    const mayhemPattern = getMovementById(mayhemDay.lifts[0].movementId)!.pattern;
    const recentIdsMayhem = getRecentMovementIds(history);
    const coreMayhem = strengthProgramCore(
      mayhemPattern,
      history,
      profile.painFlags,
      dateIso,
      mayhemDay.lifts.some((l) => l.isMaxAttempt),
    );
    return {
      date: dateIso,
      mesocycleWeek: 0,
      isRestDay: false,
      blocks: [
        ...buildWarmupBlock(mayhemPattern, recentIdsMayhem),
        ...burgenerBarbellPrep(mayhemDay.lifts),
        ...mayhemBlocks,
        ...coreMayhem,
        ...buildCooldownBlock(mayhemPattern, recentIdsMayhem),
      ],
      strengthProgramLabel: `${mayhemSpec.name} · Semana ${mayhemDay.weekNumber}/${mayhemSpec.total}`,
    };
  }

  const day = resolveStrengthProgramDay(
    program,
    dayPlan,
    profile.prs,
    autoregFactor,
    date,
    profile.trainingDaysPerWeek,
    getAvoidedPatterns(profile.painFlags, dateIso),
    profile.variantPrs,
  );
  if (!day) {
    // No hay levantamiento disponible para el rol de hoy (p.ej. Conjugado sin ningun lift de tren
    // superior o inferior elegido) o el catalogo no tiene el id esperado — cae a mantenimiento.
    return generateOffSeasonSession(profile, history, date);
  }

  const movement = getMovementById(day.movementId)!;
  const finalNotes = `${day.notes}${rampNote}${autoregNote ? ` ${autoregNote}` : ''}`;
  // "temporada"'s test de max-reps y test de complex se puntuan como WOD (reps o carga), no como
  // fuerza clasica — necesitan el bloque 'wod' para que el panel de completar pida el numero
  // correcto en vez de intentar actualizar un PR. Un complex ademas encadena varios movimientos
  // reales a la MISMA carga en vez de uno solo — cada uno es su propia entrada, en el orden real en
  // que se hacen, igual que ya hace cualquier WOD con una secuencia (ver buildLadderFillerEntries).
  const strengthBlocks: SessionBlockResult[] = day.complexMovementIds
    ? day.complexMovementIds.map((id) => ({
        block: 'wod',
        movementId: id,
        sets: day.sets,
        reps: day.reps,
        loadKg: day.loadKg,
        format: day.format,
        notes: finalNotes,
      }))
    : [
        {
          block: day.scoreAsWod ? 'wod' : 'strength',
          movementId: day.movementId,
          sets: day.sets,
          reps: day.reps,
          loadKg: day.loadKg,
          format: day.format,
          notes: finalNotes,
        },
      ];

  const recentIds = getRecentMovementIds(history);
  const warmupBlock = buildWarmupBlock(movement.pattern, recentIds);
  const cooldownBlock = buildCooldownBlock(movement.pattern, recentIds);
  // Los tests de max-reps / complex de "temporada" se puntuan como WOD (day.scoreAsWod) — ese dia no
  // lleva finisher de core, igual que un dia de intento de 1RM.
  const coreBlock = strengthProgramCore(movement.pattern, history, profile.painFlags, dateIso, Boolean(day.scoreAsWod));

  return {
    date: dateIso,
    mesocycleWeek: 0,
    isRestDay: false,
    blocks: [...warmupBlock, ...strengthBlocks, ...coreBlock, ...cooldownBlock],
    strengthProgramLabel: day.format,
  };
}

/** La sesión que toca de un programa de fuerza que convive con el macro, lista para enseñar bajo la sesión del día. */
export interface CompanionSessionPlan {
  /** Posición de la sesión en el programa (0 = la primera). */
  index: number;
  /** Semana del programa (1 = la primera) y cuántas sesiones por semana. */
  week: number;
  perWeek: number;
  /** Total de sesiones del programa; null si no tiene tope. */
  total: number | null;
  /** Semanas que dura el programa; null si no tiene tope. */
  weeks: number | null;
  /** Qué papel hace la sesión dentro del ciclo del método («Texas Method · día de volumen»). */
  role: string;
  /** «Press banca · 4×4 al 80 %» — qué es en una línea. */
  title: string;
  /** Cómo lo llama el programa («Test 1RM», «Ola 5x5…»). */
  format: string;
  movementId: string;
  /** El PR que mueve esta sesión si es un test de 1RM (para actualizarlo con la marca). */
  prKey: keyof PersonalRecords;
  sets: number;
  reps: string;
  loadKg: number;
  notes: string;
  isTest: boolean;
  /** Los bloques para enseñar (el levantamiento, o la secuencia de un complex). */
  blocks: SessionBlockResult[];
  /** Cada levantamiento de la sesión con su esquema y carga (uno en casi todos los métodos; dos en el Texas Method clásico). */
  lifts: CompanionLift[];
  /** Texas Method clásico: es el día de intensidad (marca de 5 repeticiones a batir). */
  intensity: boolean;
}

export interface CompanionLift {
  movementId: string;
  prKey: keyof PersonalRecords;
  sets: number;
  reps: string;
  loadKg: number;
  /** Es la marca a batir (Texas, viernes): se anota si salieron las 5 repeticiones. */
  attempt: boolean;
}

/**
 * La sesión número `cursor` de un programa de fuerza que CONVIVE con el macro. Es el mismo cálculo que `generateStrengthProgramSession`
 * (mismas tablas, misma autorregulación), pero la semana y el puesto del día salen del puntero del programa y no del calendario: así una
 * sesión aplazada no se pierde. null si el método no encaja como complemento (halterofilia, Mayhem) o el catálogo no tiene el movimiento.
 */
export function generateCompanionSession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  program: StrengthProgram & { companion: NonNullable<StrengthProgram['companion']> },
  todayIso: string,
  /**
   * `neutral`: sin autorregulación (la del día de hoy), para enseñar el plan tal cual y no lo que saldría hoy.
   * `projectFrom`: por dónde va el programa de verdad; el Texas proyecta las marcas de los viernes entre ahí y la sesión pedida.
   */
  opts: { neutral?: boolean; projectFrom?: number } = {},
): CompanionSessionPlan | null {
  if (!supportsCompanion(program.method)) return null;
  // Sus propias sesiones anteriores también son carga: el programa se autorregula con lo que ya hizo (ver `companionLoad.ts`).
  history = withExtraLoad(profile, history, { orphans: true });
  const today = new Date(`${todayIso}T00:00:00`);
  const index = program.companion.cursor;
  const pos = companionPosition(program, index);
  const perWeek = program.companion.weekdays.length;

  const acwrResult = computeAcwr(history, today);
  const rpeAutoreg = getRpeAutoregFactor(history, today);
  const readiness = getReadinessFactor(getReadinessCheckForDate(profile.readinessLog, todayIso));
  const strengthRampFactor = getRampFactor(profile.intensityRamp, 'strength', today);
  // Sigue el momento del macro: descarga, taper y días de competición bajan el programa (aviso y recorte, nunca bloqueo). Ver `companionPhase.ts`.
  const phase = opts.neutral ? { setScale: 1, loadScale: 1, note: '' } : companionPhaseAdjust(profile, history, today);
  const autoregFactor = opts.neutral ? 1 : combineAutoregFactors(getAutoregFactor(acwrResult.zone), rpeAutoreg.factor, readiness.factor) * strengthRampFactor * phase.loadScale;
  const autoregNote = opts.neutral ? '' : [phase.note, getAutoregNote(acwrResult.zone, acwrResult.coldStart), rpeAutoreg.note, readiness.note].filter(Boolean).join(' ');

  const rampNote = strengthRampFactor < 1 ? ' Rampa de vuelta activa — carga reducida a propósito mientras coges ritmo de nuevo.' : '';

  // Texas Method clásico: dos levantamientos por sesión y progresión por marcas (ver `texasClassic.ts`), no una tabla fija por día.
  if (program.method === 'texas') {
    const texas = texasSessionAt(index, program.companion, profile.prs, { from: opts.projectFrom ?? index, autoreg: autoregFactor, setScale: phase.setScale });
    const notes = `${texas.note}${rampNote}${autoregNote ? ` ${autoregNote}` : ''}`;
    const names = texas.lifts.map((l) => getMovementById(l.movementId)?.name ?? l.movementId);
    if (texas.lifts.some((l) => !getMovementById(l.movementId))) return null;
    const lifts: CompanionLift[] = texas.lifts.map((l) => ({ movementId: l.movementId, prKey: l.liftKey, sets: l.sets, reps: String(l.reps), loadKg: l.loadKg, attempt: l.attempt }));
    const main = lifts[0];
    return {
      index,
      week: texas.week + 1,
      perWeek,
      total: companionTotalSessions(program),
      weeks: companionWeeks(program),
      role: texas.roleLabel,
      title: `${names.join(' + ')} · ${texas.role === 'volumen' ? 'volumen' : texas.role === 'recuperacion' ? 'recuperación' : 'marca de 5'}`,
      format: texas.roleLabel,
      movementId: main.movementId,
      prKey: main.prKey,
      sets: main.sets,
      reps: main.reps,
      loadKg: main.loadKg,
      notes,
      isTest: false,
      blocks: texas.lifts.map((l) => ({ block: 'strength', movementId: l.movementId, sets: l.sets, reps: String(l.reps), loadKg: l.loadKg, format: texas.roleLabel, notes })),
      lifts,
      intensity: texas.role === 'intensidad',
    };
  }

  const dayPlan: DayPlan = { isTrainingDay: true, trainingDayIndex: pos.dayInWeek, strengthPattern: 'squat', olyFamily: 'snatch', isRecoveryDay: false };
  const day = resolveStrengthProgramDay(
    program,
    dayPlan,
    profile.prs,
    autoregFactor,
    new Date(`${pos.syntheticDate}T00:00:00`),
    perWeek,
    getAvoidedPatterns(profile.painFlags, todayIso),
    profile.variantPrs,
  );
  if (!day) return null;
  const movement = getMovementById(day.movementId);
  if (!movement) return null;

  const notes = `${day.notes}${rampNote}${autoregNote ? ` ${autoregNote}` : ''}`;
  const blocks: SessionBlockResult[] = day.complexMovementIds
    ? day.complexMovementIds.map((id) => ({ block: 'wod', movementId: id, sets: day.sets, reps: day.reps, loadKg: day.loadKg, format: day.format, notes }))
    : [{ block: day.scoreAsWod ? 'wod' : 'strength', movementId: day.movementId, sets: day.sets, reps: day.reps, loadKg: day.loadKg, format: day.format, notes }];

  const total = companionTotalSessions(program);
  const isTest = isCompanionTestSession(program, index);
  const scheme = day.reps && day.sets > 0 ? `${day.sets}×${day.reps}` : day.format;
  return {
    index,
    week: pos.week + 1,
    perWeek,
    total,
    weeks: companionWeeks(program),
    role: day.format,
    title: `${movement.name} · ${isTest ? 'test' : scheme}`,
    format: day.format,
    movementId: day.movementId,
    prKey: day.prKey,
    sets: day.sets,
    reps: day.reps,
    loadKg: day.loadKg,
    notes,
    isTest,
    blocks,
    lifts: [{ movementId: day.movementId, prKey: day.prKey, sets: day.sets, reps: day.reps, loadKg: day.loadKg, attempt: false }],
    intensity: false,
  };
}

/**
 * Bloque(s) wod opcional para añadir sobre un dia de programa de fuerza ya generado — no sustituye
 * la sesion, se anade encima (ver `Planificacion.tsx`). El caso "trae el WOD real de tu
 * macrociclo pausado" no vive aqui: la UI ya tiene que generarlo para poder mostrar una vista
 * previa antes de confirmar, y llamar dos veces a `generateDailySession` (una para la vista previa,
 * otra al confirmar) podria dar resultados distintos por la aleatoriedad interna del motor — asi
 * que la UI genera una vez y reutiliza ese mismo resultado al confirmar, sin pasar por aqui.
 */
export function buildStrengthProgramWodAddition(
  history: SessionHistoryEntry[],
  type: SessionOverrideType,
  painFlags: PainFlag[] | undefined,
  dateIso: string,
  intensityRamp?: IntensityRamp,
): { blocks: SessionBlockResult[] } {
  const recentIds = getRecentMovementIds(history);
  const avoidedPatterns = getAvoidedPatterns(painFlags, dateIso);
  const wodRampActive = isWodRampActive(intensityRamp, new Date(`${dateIso}T00:00:00`));
  const wodBlocks =
    type === 'recovery' ? buildRecoveryWodBlock(recentIds, avoidedPatterns) : buildMaintenanceWodBlock(recentIds, avoidedPatterns, wodRampActive);
  return { blocks: wodBlocks };
}

/** Punto unico de decision: programa de fuerza pura (si hay uno activo) > macrociclo > mantenimiento. */
export function generateSessionForDate(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  date: Date,
  goals: Goal[],
): DailySession {
  const dateIso = toLocalIsoDate(date);
  // La carga del programa de fuerza que convive con el macro cuenta: el semáforo, la carga acumulada y la autorregulación la ven (ver `companionLoad.ts`).
  history = withExtraLoad(profile, history, { orphans: true });
  // Un programa que convive con el macro no sustituye la sesión: el macro manda y el programa se ofrece aparte (`strengthCompanion.ts`).
  const activeMacro = getActiveMacrocycle(profile.macrocycles, dateIso);
  // La temporada escrita de antemano manda: mientras dure, ningún programa de fuerza la sustituye.
  const activeProgram = activeMacro?.plan ? undefined : getActiveStrengthProgram((profile.strengthPrograms ?? []).filter((p) => !p.companion), dateIso);
  // Generación DETERMINISTA: el RNG del motor se siembra con la estructura activa + la fecha, así
  // que el mismo perfil sincronizado produce EXACTAMENTE la misma sesión en cualquier dispositivo y
  // en cada refresco. `withSeededRng` es síncrono y restaura `Math.random` al salir.
  const seedKey = `sess:${activeProgram?.id ?? activeMacro?.id ?? 'off'}:${dateIso}`;
  // "Regenerar sesión": cada pulsación sube la variante del dia y cambia SOLO la semilla del WOD (ver `withWodVariant`).
  const variant = !planningPass && activeMacro && !activeProgram ? (profile.regenVariants?.[dateIso] ?? 0) : 0;
  const prevVariant = wodVariant;
  const prevSeedKey = wodSeedKey;
  const prevPick = lastRealPick;
  const prevNeed = wantedWodNeed;
  wodVariant = variant;
  wodSeedKey = seedKey;
  lastRealPick = null;
  // La categoría de «Tu nivel» que conviene completar hoy: empuja un poco la elección del WOD real (ver `wodCategoryNeed`).
  wantedWodNeed = realWodSelection ? wodCategoryNeed(profile, history, dateIso) : null;
  try {
    const generated = withSeededRng(seedKey, () => {
      if (activeProgram) return generateStrengthProgramSession(profile, history, activeProgram, date);
      return activeMacro
        ? generateDailySession(profile, history, activeMacro, date, goals)
        : generateOffSeasonSession(profile, history, date);
    });
    const session = applyWodEffort(generated, profile, history, dateIso);
    return variant > 0 ? { ...session, regenVariant: variant } : session;
  } finally {
    wodVariant = prevVariant;
    wodSeedKey = prevSeedKey;
    lastRealPick = prevPick;
    wantedWodNeed = prevNeed;
  }
}

/**
 * Elegir el WOD por el esfuerzo de hoy (ver `wodEffort.ts`): con la sesión entera ya generada se mira qué WOD, de los que ya
 * encajaban, deja el esfuerzo previsto dentro del objetivo del día. En modo `shadow` (el de por defecto) solo se cuenta en las
 * razones del día lo que se habría elegido; en `on` se sirve ese WOD. No toca los días especiales de la competición (simulacro,
 * activación, víspera, evento, recuperación), los dobles WOD, las sesiones propias ni la pasada de planificación de la semana.
 */
function applyWodEffort(session: DailySession, profile: AthleteProfile, history: SessionHistoryEntry[], dateIso: string): DailySession {
  const mode = profile.wodEffortMode ?? DEFAULT_WOD_EFFORT_MODE;
  const pick = lastRealPick;
  if (mode === 'off' || !pick || planningPass) return session;
  if (session.isRestDay || session.doubleWod || session.source === 'custom') return session;
  const comp = session.competition;
  if (comp && (comp.simulacro || comp.eventDay || comp.phase === 'activacion' || comp.phase === 'vispera' || comp.phase === 'evento' || comp.phase === 'post')) return session;
  // La sesión debe seguir llevando el WOD que se eligió (una regla posterior pudo cambiarlo).
  const servedId = pick.served.wod.id;
  const wodBlocks = session.blocks.filter((b) => b.block === 'wod');
  if (wodBlocks.length === 0 || !wodBlocks.some((b) => b.wodCatalogId === servedId || (b.wodLibraryId !== undefined && `lib:${b.wodLibraryId}` === servedId))) return session;

  const planned = estimatePlannedStrain(session, history, learnStrain(profile, history, dateIso).bias);
  const current = getWodProfile(servedId);
  if (!planned || !current || current.expectedMin === null) return session;
  const target = profile.strainTargets?.[dateIso] ?? buildStrainTarget(profile, history, dateIso);
  const candidates = rerankByEffort(pick.ranked, planned, target, current, getWodProfile);
  if (candidates.length === 0) return session;
  // Si el WOD de siempre ya deja el esfuerzo dentro del objetivo (o a un paso), no se toca: solo se cambia lo que de verdad no encaja.
  const currentFit = effortFitScore(planned.strain, target);
  let chosen: ReturnType<typeof rerankByEffort>[number] | undefined;
  if (currentFit < KEEP_IF_FIT_ATLEAST) {
    // Mismo sorteo ponderado y misma semilla que la elección de siempre, pero sobre la puntuación que incluye el esfuerzo.
    const byId = new Map(candidates.map((c) => [c.ranked.wod.id, c]));
    const sequence = rankedSequence(candidates.map((c) => ({ ...c.ranked, score: c.combined })), seededRng(`wod-pick:${wodSeedKey}:0`));
    const slot = sequence.length > 0 ? sequence[wodVariant % sequence.length] : null;
    const better = slot ? byId.get(slot.wod.id) : undefined;
    // Solo si el elegido encaja claramente mejor que el actual (no por un punto de diferencia).
    if (better && better.fit >= currentFit + MIN_FIT_GAIN) chosen = better;
  }
  chosen ??= candidates.find((c) => c.ranked.wod.id === servedId) ?? candidates[0];

  const range = `${target.low}–${target.high}`;
  const nameOf = (w: CatalogWod) => w.name;
  const now = Math.round(planned.strain);
  const same = chosen.ranked.wod.id === servedId;
  const chosenStrain = chosen.strain === null ? null : Math.round(chosen.strain);
  const baseReasons = session.coachReasons ?? [];

  if (mode === 'shadow') {
    const line = same
      ? `Prueba de esfuerzo: este WOD ya encaja con tu objetivo de hoy (${range}); esfuerzo previsto ~${now}.`
      : `Prueba de esfuerzo (aún no se aplica): con tu objetivo de hoy (${range}) y un esfuerzo previsto de ~${now}, el coach habría elegido ${nameOf(chosen.ranked.wod)} (~${chosenStrain ?? '?'}) en lugar de ${nameOf(pick.served.wod)}.`;
    return { ...session, coachReasons: [...baseReasons, line] };
  }

  if (same) return { ...session, coachReasons: [...baseReasons, `El WOD encaja con tu objetivo de esfuerzo de hoy (${range}); esfuerzo previsto ~${now}.`] };
  const served = serveRealWod(chosen.ranked, pick.ctx, pick.a);
  if (!served) return session;
  const first = session.blocks.findIndex((b) => b.block === 'wod');
  const blocks = [...session.blocks.slice(0, first), ...served.blocks, ...session.blocks.slice(first).filter((b) => b.block !== 'wod')];
  const oldReasons = new Set(pick.served.reasons);
  const reasons = [
    ...baseReasons.filter((r) => !oldReasons.has(r)),
    ...served.reasons,
    `Elegido por tu esfuerzo de hoy: objetivo ${range}, con este WOD el esfuerzo previsto es ~${chosenStrain ?? now} (con ${nameOf(pick.served.wod)} sería ~${now}).`,
  ];
  return { ...session, blocks, coachReasons: Array.from(new Set(reasons)) };
}

/**
 * Variante del WOD de la sesion que se esta generando (0 = la de siempre). Va aparte del RNG principal para que
 * regenerar cambie el WOD sin tocar el resto de decisiones del dia. Se fija en `generateSessionForDate` (sincrono).
 */
let wodVariant = 0;
/** Clave (macro + fecha) del dia que se esta generando: semilla del sorteo del WOD real, independiente del flujo del resto del dia. */
let wodSeedKey = 'x';
/** La categoría de «Tu nivel» que falta hoy (ver `wodCategoryNeed`); null = la selección del WOD es la de siempre. */
let wantedWodNeed: WodNeed | null = null;
function withWodVariant<T>(macroId: string, dateIso: string, fn: () => T): T {
  return wodVariant > 0 ? withSeededRng(`wod:${macroId}:${dateIso}:v${wodVariant}`, fn) : fn();
}

/**
 * Genera y bloquea el movimiento de fuerza/oly de cada dia de una semana (lunes a domingo) de una
 * sola vez — "el coach planifica y bloquea la semana" sin depender de un disparador real de domingo
 * (ver AthleteProfile.weeklyLocks). Encadena cada dia generado como una entrada de historial
 * "simulada" (mismo `toHistoryEntry` que usa completar una sesion de verdad, con valores neutros:
 * Rx, RPE 7, 60 min — no se persisten ni se muestran, solo alimentan la variedad DENTRO de la
 * semana) antes de generar el siguiente, para que "no repetir patron/familia dos dias seguidos" y
 * "hueco semanal" funcionen igual que si ya se hubiera entrenado. Solo se extrae el `movementId`
 * elegido — la carga de esta pasada se descarta; se recalcula fresca cada vez que esa fecha se
 * genera de verdad (ver `weekLock` en `generateDailySession`).
 *
 * Solo tiene efecto en dias que caen dentro de un macrociclo activo (unico camino que hoy lee
 * `weeklyLocks`) — un dia de programa de fuerza pura o fuera de estructura ignora el bloqueo.
 */
export function planWeekLocks(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  mondayDate: Date,
  goals: Goal[],
  options?: {
    /** Re-planificacion parcial: solo se (re)deciden los dias desde esta fecha; los anteriores no se tocan. */
    fromDate?: Date;
    /** Sesiones ya fijadas por el atleta (editadas a mano o registradas) — no se re-deciden ni se
     *  bloquean, pero cuentan como historial simulado para que la variedad de los dias que quedan las tenga en cuenta. */
    protectedSessions?: Record<string, DailySession>;
    /** Se estampa en cada bloqueo (`plannedOn`). */
    plannedOn?: string;
  },
): NonNullable<AthleteProfile['weeklyLocks']> {
  const locks: NonNullable<AthleteProfile['weeklyLocks']> = {};
  const fromIso = options?.fromDate ? toLocalIsoDate(options.fromDate) : null;
  const protectedSessions = options?.protectedSessions ?? {};
  // Los bloqueos viejos de los dias que se van a (re)decidir se quitan: si no, generar cada dia los
  // obedeceria en vez de decidir de nuevo.
  const strippedLocks = { ...(profile.weeklyLocks ?? {}) };
  for (let i = 0; i < 7; i++) {
    const d = new Date(mondayDate);
    d.setDate(d.getDate() + i);
    const iso = toLocalIsoDate(d);
    if (!protectedSessions[iso] && (!fromIso || iso >= fromIso)) delete strippedLocks[iso];
  }
  const planProfile: AthleteProfile = { ...profile, weeklyLocks: strippedLocks };
  let workingHistory = history;
  for (let i = 0; i < 7; i++) {
    const day = new Date(mondayDate);
    day.setDate(day.getDate() + i);
    const dateIso = toLocalIsoDate(day);
    if (fromIso && dateIso < fromIso) continue;
    const fixed = protectedSessions[dateIso];
    if (fixed) {
      if (!workingHistory.some((h) => h.date === dateIso)) workingHistory = [...workingHistory, toHistoryEntry(fixed, 'rx', 7, 60)];
      continue;
    }
    // Un día que ya está en el historial real (entrenado) no se planifica de nuevo: cuenta tal cual para los siguientes.
    if (workingHistory.some((h) => h.date === dateIso)) continue;
    // Simulacion de planificacion: ver `planningPass` (el veto por estado real no aplica al decidir la estructura).
    planningPass = true;
    let session: DailySession;
    try {
      session = generateSessionForDate(planProfile, workingHistory, day, goals);
    } finally {
      planningPass = false;
    }
    const strengthMovementId = session.blocks.find((b) => b.block === 'strength')?.movementId;
    // El primer tecnico del complejo de oly ("2-3" reps) no es el levantamiento principal — se salta
    // para no bloquear el dia a un movimiento de calentamiento en vez del lift de verdad.
    // Un día de complejo bloquea el complejo (no su primer paso como si fuera el levantamiento del día).
    const olyComplexId = session.blocks.find((b) => b.block === 'oly' && b.complex)?.complex?.id;
    const olyMovementId = olyComplexId ? undefined : session.blocks.find((b) => b.block === 'oly' && !b.subgroup && b.reps !== '2-3')?.movementId;
    const accessoryEntries = session.blocks.filter(
      (b): b is typeof b & { accessoryRole: AccessoryRole } => b.block === 'accessory' && Boolean(b.accessoryRole),
    );
    const accessoryMovements =
      accessoryEntries.length > 0
        ? Object.fromEntries(accessoryEntries.map((b) => [b.accessoryRole, b.movementId]))
        : undefined;
    // Solo los dias que la simulacion marco como dia de test llevan un benchmark que bloquear — el
    // WOD "normal" (no-benchmark) no se bloquea, sigue variando hasta que se entrena.
    // Un WOD de programación real servido como tarjeta (`wodCatalogId`) lleva tambien id `benchmark:`, pero no es un dia de test: no se bloquea.
    const wodBlockToday = session.blocks.find((b) => b.block === 'wod');
    // Un test de nivel tampoco se bloquea: si se aplaza, ese lunes debe volver a su WOD de referencia.
    const wodBenchmarkMovementId = wodBlockToday?.wodCatalogId || session.levelTest ? undefined : wodBlockToday?.movementId;
    const wodBenchmarkId = wodBenchmarkMovementId?.startsWith('benchmark:')
      ? wodBenchmarkMovementId.replace('benchmark:', '')
      : undefined;
    // Un dia de doble WOD (solo acondicionamiento) no lleva ni fuerza ni oly: se bloquea igualmente para
    // que ese dia no cambie de estructura (doble <-> normal) al regenerarse.
    const doubleWod = session.doubleWod ? true : undefined;
    if (strengthMovementId || olyMovementId || olyComplexId || accessoryMovements || wodBenchmarkId || doubleWod) {
      locks[dateIso] = { strengthMovementId, olyMovementId, olyComplexId, accessoryMovements, wodBenchmarkId, doubleWod, doubleDecided: isDoubleWodEnabled() ? true : undefined, split: usesWeeklySplit(profile) ? true : undefined, plannedOn: options?.plannedOn, gen: SESSION_GEN_VERSION };
    }
    workingHistory = [...workingHistory, toHistoryEntry(session, 'rx', 7, 60)];
  }
  return locks;
}

/**
 * Sesión que daría el macrociclo `macro` en `date` — misma semilla determinista que usaría
 * `generateSessionForDate` si ese macro fuese la estructura activa. La usa la vista previa de
 * "añadir el WOD de mi macro" a un día de programa de fuerza, para que lo que se ve sea lo que se
 * añade.
 */
export function previewMacroSession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  macro: Macrocycle,
  date: Date,
  goals: Goal[],
): DailySession {
  return withSeededRng(`sess:${macro.id}:${toLocalIsoDate(date)}`, () =>
    generateDailySession(profile, history, macro, date, goals),
  );
}

/**
 * True si hay un macrociclo o un programa de fuerza activo esa fecha — la UI lo usa para decidir
 * si auto-generar algo (`generateSessionForDate` siempre devuelve contenido) o esperar a que el
 * atleta elija que hacer (ver el estado "sin macrociclo activo" de Planificacion/WeekStrip/
 * NextWeekPreview). Antes solo miraba el macrociclo, lo que dejaba un programa de fuerza activo
 * sin mostrarse hasta que el atleta lo eligiera manualmente — ahora cualquiera de los dos cuenta.
 */
export function hasActiveTrainingStructure(profile: AthleteProfile, dateIso: string): boolean {
  return Boolean(getActiveStrengthProgram((profile.strengthPrograms ?? []).filter((p) => !p.companion), dateIso) || getActiveMacrocycle(profile.macrocycles, dateIso));
}

/**
 * True si una sesion cacheada quedo huerfana: la genero un plan periodizado (macrociclo -> `mesocycleWeek`
 * 1-4, o programa de fuerza -> `strengthProgramLabel`) pero ya no hay ninguna estructura activa que la
 * gobierne esa fecha — el atleta borro el macro/programa. Seguir sirviendola mostraria un entreno de un
 * plan que ya no existe. Las sesiones propias (`source: 'custom'`), las elegidas a mano (`swapLabel`) y
 * las de mantenimiento (`mesocycleWeek === 0`, sin label) no dependen de ninguna estructura y no se tocan.
 */
export function isCachedSessionOrphaned(session: DailySession, profile: AthleteProfile, dateIso: string): boolean {
  if (session.source === 'custom' || session.swapLabel || session.editedByAthlete) return false;
  const periodized = session.mesocycleWeek > 0 || Boolean(session.strengthProgramLabel);
  return periodized && !hasActiveTrainingStructure(profile, dateIso);
}

/**
 * True si una sesion periodizada cacheada la genero una version anterior del motor
 * (`genVersion` < `SESSION_GEN_VERSION`, o ausente = version 0). La UI la descarta y regenera
 * —determinista, misma semilla— para que un cambio del generador se propague a todos los
 * dispositivos en la siguiente apertura sin pasos manuales, y no se queden mostrando dias
 * distintos entre PC y movil. El que llama debe respetar aparte las sesiones ya registradas
 * (esas no se regeneran aunque el sello sea viejo). Sesiones propias (`source: 'custom'`),
 * elegidas a mano (`swapLabel`), corregidas a mano (`editedByAthlete`) y de mantenimiento (no
 * periodizadas) nunca son "viejas".
 */
export function isCachedSessionStale(
  session: DailySession,
  lock?: WeeklyLock,
  history?: readonly { date: string }[],
  /** Avisos de molestia actuales: si los que afectan a la fecha de la sesion ya no son los de cuando se genero, se regenera. */
  painFlags?: readonly PainFlag[],
  /** Variante del WOD que el perfil lleva para la fecha de la sesion (`regenVariants`): si la cacheada es de otra (se regenero en otro dispositivo), se regenera. */
  regenVariant?: number,
): boolean {
  if (session.source === 'custom' || session.swapLabel || session.editedByAthlete) return false;
  const periodized = session.mesocycleWeek > 0 || Boolean(session.strengthProgramLabel);
  if (!periodized) return false;
  if ((session.genVersion ?? 0) < SESSION_GEN_VERSION) return true;
  if (regenVariant !== undefined && (session.regenVariant ?? 0) !== regenVariant) return true;
  if (painFlags !== undefined && session.genPainStamp !== undefined && session.genPainStamp !== painStamp(painFlags, session.date)) return true;
  if (history && cachedSessionPredatesHistory(session, history)) return true;
  return lock ? cachedSessionDisagreesWithLock(session, lock) : false;
}

/**
 * True si el historial cambio desde que se genero la sesion cacheada (se registro una sesion, o una
 * retroactiva) y el dia AUN no esta entrenado (su fecha es posterior a la ultima sesion registrada):
 * la cacheada ya no refleja lo que el coach sabe — ACWR, RPE reciente, descarga, calibracion del
 * objetivo... — asi que se regenera. Los movimientos de fuerza/oly/accesorio/test siguen fijos por el
 * bloqueo semanal; lo que se adapta es lo que debe adaptarse. Sin huella (cacheada anterior a ella) no
 * se puede saber, y no se considera vieja por esto.
 */
function cachedSessionPredatesHistory(session: DailySession, history: readonly { date: string }[]): boolean {
  if (session.genHistoryStamp === undefined) return false;
  if (session.date <= lastHistoryDate(history)) return false;
  return session.genHistoryStamp !== historyStamp(history);
}

type WeeklyLock = NonNullable<AthleteProfile['weeklyLocks']>[string];

/**
 * True si la sesion cacheada (no editada ni registrada) no coincide con el bloqueo semanal vigente de
 * su fecha — p.ej. porque se re-planifico la semana tras un dia perdido, o porque la cacheo una vista
 * previa anterior al bloqueo. Sirve para que la cache nunca contradiga al bloqueo. Solo compara los
 * movimientos principales (fuerza/oly/benchmark), que son lo que el bloqueo fija.
 */
function cachedSessionDisagreesWithLock(session: DailySession, lock: WeeklyLock): boolean {
  // En la temporada escrita de antemano manda el plan: un bloqueo semanal antiguo (p. ej. llegado de otro dispositivo) no opina.
  if (session.planLabel) return false;
  // Estructura del dia: doble vs normal. Un dia planificado como doble que hoy salio normal por un veto de
  // seguridad (`doubleWodSkipped`) NO es un desacuerdo; uno cacheado como doble cuando el bloqueo lo
  // planifico normal (o al reves, sin veto) si.
  // Solo si el bloqueo decidio la estructura (`doubleDecided`): uno anterior al doble no opina.
  if (lock.doubleDecided) {
    if (lock.doubleWod) {
      if (!session.doubleWod && !session.doubleWodSkipped) return true;
    } else if (session.doubleWod) {
      return true;
    }
  }
  // Un bloqueo que fijó un movimiento de mancuernas como principal de fuerza (error antiguo) ya no opina: ese movimiento se ignora al generar.
  if (lock.strengthMovementId && !PER_DUMBBELL_ACCESSORY_IDS.has(lock.strengthMovementId)) {
    const id = session.blocks.find((b) => b.block === 'strength')?.movementId;
    if (id && id !== lock.strengthMovementId) return true;
  }
  // El oly del viernes de doble WOD es fijo (Squat Snatch + Clean & Jerk, ver `buildFridayOlyBlock`),
  // no un movimiento "elegido" que el bloqueo semanal pudiera fijar — un `olyMovementId` heredado de
  // una planificacion anterior al doble (dia normal, una sola familia) no tiene nada que decir aqui.
  // Un día de complejo no se compara por movimiento: lo decide el complejo bloqueado (y un veto del día puede dejarlo sin complejo).
  if (lock.olyMovementId && !session.doubleWod && !session.blocks.some((b) => b.block === 'oly' && b.complex)) {
    const id = session.blocks.find((b) => b.block === 'oly' && !b.subgroup && b.reps !== '2-3')?.movementId;
    if (id && id !== lock.olyMovementId) return true;
  }
  if (lock.wodBenchmarkId && !session.wodLockSkipped) {
    const id = session.blocks.find((b) => b.block === 'wod')?.movementId;
    if (id && id !== `benchmark:${lock.wodBenchmarkId}`) return true;
  }
  return false;
}

/**
 * Una sesion ya REGISTRADA no se regenera (perderia lo que el atleta hizo y sus ediciones), pero si
 * puede adoptar los campos NUEVOS que aporte una version posterior del motor sin cambiar la
 * prescripcion — p.ej. `logAsSingle`, que solo habilita una fila de registro. Se regenera con el
 * historial de entonces (sin la entrada de hoy, para reproducir la misma sesion determinista) y, si
 * la estructura de bloques coincide 1:1 (mismo `block` y `movementId` en cada indice), se copian solo
 * las claves AUSENTES en la sesion cacheada — nunca se sobrescribe carga, series, reps ni notas. Si
 * la estructura no coincide o no hay nada que anadir, devuelve la MISMA referencia intacta.
 */
export function adoptAdditiveEngineFields(
  cached: DailySession,
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  date: Date,
  goals: Goal[],
): DailySession {
  if (cached.source === 'custom' || cached.swapLabel || cached.editedByAthlete) return cached;
  const iso = toLocalIsoDate(date);
  const fresh = generateSessionForDate(profile, history.filter((h) => h.date !== iso), date, goals);
  if (fresh.blocks.length !== cached.blocks.length) return cached;
  const aligned = cached.blocks.every(
    (b, i) => fresh.blocks[i] && fresh.blocks[i].block === b.block && fresh.blocks[i].movementId === b.movementId,
  );
  if (!aligned) return cached;

  let changed = false;
  const blocks = cached.blocks.map((b, i) => {
    const f = fresh.blocks[i];
    let merged = b;
    for (const k of Object.keys(f) as (keyof SessionBlockResult)[]) {
      if (merged[k] === undefined && f[k] !== undefined) {
        merged = { ...merged, [k]: f[k] } as SessionBlockResult;
        changed = true;
      }
    }
    return merged;
  });
  return changed ? { ...cached, blocks } : cached;
}

/** Las repeticiones hechas de GHD o muscle-up en la pieza corta de un día de la temporada (las series marcadas × las repeticiones). */
function gymDoneOf(session: DailySession): Pick<SessionHistoryEntry, 'gymDone'> {
  const done = session.blocks.filter((b) => b.block === 'accessory' && b.format === GYM_FORMAT && GYM_DOSES[b.movementId] && !b.notDone);
  if (done.length === 0) return {};
  return { gymDone: Object.fromEntries(done.map((b) => [b.movementId, (b.loggedSets ?? b.sets ?? 0) * (Number(b.reps) || 0)])) };
}

export function toHistoryEntry(
  session: DailySession,
  rxOrScaled: RxOrScaled,
  rpe: number,
  durationMin: number,
  wodResult?: WodResult,
  testLoadKg?: number,
  /** Resultado de la parte 2 de un dia de doble WOD. */
  wodResult2?: WodResult,
  /** Qué se escaló del WOD y cómo de duro fue (ver `WodScalingEntry`). */
  wodDetail?: { scaling?: SessionHistoryEntry['wodScaling']; feel?: SessionHistoryEntry['wodFeel'] },
): SessionHistoryEntry {
  // Un WOD de programación real servido como tarjeta (`benchmark:…`) aporta sus movimientos reales al análisis de dominios.
  const wodMovementIds = session.blocks
    .filter((b) => b.block === 'wod')
    .flatMap((b) => (b.wodCatalogId ? realWodMovementIds(b.wodCatalogId) ?? [b.movementId] : [b.movementId]));
  // Los WODs reales del dia (uno, o dos en un doble WOD), con su id de catalogo.
  const catalogIdsOfDay = [
    ...new Set(
      session.blocks
        .filter((b) => b.block === 'wod')
        .map((b) => b.wodCatalogId ?? (b.wodLibraryId ? `lib:${b.wodLibraryId}` : undefined))
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const strengthMovement = session.blocks.find((b) => b.block === 'strength');
  const olyMovement = session.blocks.find((b) => b.block === 'oly' && !b.subgroup);
  // Dia mixto (viernes de doble WOD, o cierre "Day 5 de Mayhem" de un dia normal): se entrenaron las
  // dos familias, asi que ninguna "domina" — no se anota ninguna, para no sesgar el cortafuegos
  // anti-repeticion (`dominantOlyFamily` en movementBalance.ts) hacia evitar la que de verdad se hizo.
  const olyIds = session.blocks.filter((b) => b.block === 'oly' && !b.subgroup).map((b) => b.movementId);
  const olyMixed = olyIds.some((id) => id.includes('snatch')) && olyIds.some((id) => id.includes('clean') || id.includes('jerk'));
  // Banda BASE del objetivo del WOD (sin el ajuste de calibracion), para medir despues cuanto rinde el
  // atleta frente a la estimacion del motor (ver `getWodPerformance`).
  // El formato se lee del primer bloque de WOD (los objetivos cualitativos —interval, emom— no tienen
  // banda numerica pero su formato tambien alimenta la memoria de formato); la banda, del que la tenga.
  const wodKindBlock = session.blocks.find((b) => b.block === 'wod');
  // `wodResult` es el de la parte 1 (o del unico WOD): la banda base con la que se compara tiene que ser
  // la suya, no la objetivo publicado de la parte 2 (un WOD real, que no se calibra).
  const wodTargetBlock = session.blocks.find((b) => b.block === 'wod' && b.wodPart !== 2 && b.wodTarget && b.wodTarget.high > 0);
  // Un WOD editado a mano ya no es el que el motor estimo: su resultado no informa de la calibracion.
  const wodBase: SessionHistoryEntry['wodTargetBase'] =
    // Un WOD real ('library') trae el objetivo que PUBLICO la fuente, no una estimacion del motor: no sirve para calibrar.
    wodTargetBlock?.wodTarget && wodTargetBlock.wodKind && wodTargetBlock.wodKind !== 'library' && !session.editedByAthlete
      ? {
          kind: wodTargetBlock.wodKind,
          unit: wodTargetBlock.wodTarget.unit,
          mid: (wodTargetBlock.wodTarget.low + wodTargetBlock.wodTarget.high) / 2 / (wodTargetBlock.wodTarget.calibration ?? 1),
        }
      : undefined;
  return {
    date: session.date,
    mesocycleWeek: session.mesocycleWeek,
    // Un complejo aporta todos sus pasos: así el sorteo de variedad sabe que se han usado hace poco.
    movementIds: session.blocks.flatMap((b) => (b.complex ? b.complex.steps.map((s) => s.movementId) : [b.movementId])),
    rxOrScaled,
    rpe,
    durationMin,
    wodResult,
    ...(wodResult2 ? { wodResult2 } : {}),
    ...(wodDetail?.scaling ? { wodScaling: wodDetail.scaling } : {}),
    ...(wodDetail?.feel ? { wodFeel: wodDetail.feel } : {}),
    testLoadKg,
    wodMovementIds: wodMovementIds.length > 0 ? wodMovementIds : undefined,
    ...gymDoneOf(session),
    strengthPattern: strengthMovement ? getMovementById(strengthMovement.movementId)?.pattern : undefined,
    olyFamily: olyMixed ? undefined : olyMovement ? (olyMovement.movementId.includes('snatch') ? 'snatch' : 'clean') : undefined,
    energySystem: session.energySystem,
    wodFormatKind: wodKindBlock?.wodKind,
    // En un dia de doble WOD el WOD real es la parte 2, no el primer bloque.
    wodLibraryId: session.blocks.find((b) => b.block === 'wod' && b.wodLibraryId)?.wodLibraryId,
    wodCatalogId: session.blocks.find((b) => b.block === 'wod' && b.wodCatalogId)?.wodCatalogId,
    ...(catalogIdsOfDay.length > 1 ? { wodCatalogIds: catalogIdsOfDay } : {}),
    wodTargetBase: wodBase,
    // Los bloques del WOD (sin las notas largas), para poder repetirlo luego y correr contra la marca de entonces.
    ...(wodBlocksToKeep(session).length > 0 ? { wodBlocks: wodBlocksToKeep(session) } : {}),
  };
}

/** Los bloques de WOD de la sesión que se guardan en el historial: sin las notas (son largas y se regeneran) ni la nota libre de una sesión propia. */
function wodBlocksToKeep(session: DailySession): SessionBlockResult[] {
  return session.blocks
    .filter((b) => b.block === 'wod' && b.movementId !== 'custom-wod-note')
    .map((b) => {
      const { notes: _notes, ...rest } = b;
      void _notes;
      return rest;
    });
}

/**
 * Los bloques de un WOD de programación real (`lib:…` / `bm:…`) tal como se sirven, con las cargas del coach para ti hoy y sin recortes. Sirve
 * para volver a poner un WOD ya hecho, también uno anterior a que se guardaran los bloques. null si el id ya no está en el catálogo.
 */
export function serveCatalogWodBlocks(catalogId: string, profile: AthleteProfile): SessionBlockResult[] | null {
  const wod = getWodCatalog().find((w) => w.id === catalogId);
  if (!wod) return null;
  const bodyweightKg = latestBodyweightKg(profile.bodyweightLog);
  const notes = `Repites un WOD de la programación de ${SOURCE_LABEL[wod.source]} (${wod.name}): correrás contra tu marca de entonces.`;
  if (wod.origin === 'library') {
    const lw = getLibraryWod(wod.refId);
    return lw ? serveLibraryWod(lw, notes, profile.prs, bodyweightKg, 1) : null;
  }
  const bm = benchmarkWorkouts.find((w) => w.id === wod.refId);
  if (!bm) return null;
  const benchmarkLoads: Record<string, number> = {};
  for (const id of bm.movements) {
    const m = getMovementById(id);
    const kg = m ? wodMovementLoadKg(m, profile.prs, bodyweightKg, 1) : undefined;
    if (kg !== undefined && kg > 0) benchmarkLoads[id] = kg;
  }
  return [
    {
      block: 'wod',
      movementId: `benchmark:${bm.id}`,
      format: bm.format,
      notes: `${bm.name} — ${localizeWodText(bm.format)}. ${notes}`,
      wodCatalogId: wod.id,
      ...(Object.keys(benchmarkLoads).length > 0 ? { benchmarkLoads } : {}),
    },
  ];
}
