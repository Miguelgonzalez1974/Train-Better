import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { computeAcwr, getAcwrTrend } from '../../engine/loadMetrics';
import { computeAdherenceStreak, computeWeekCount } from '../../engine/adherence';
import { getMonthlyStats } from './stats';
import { loadHistoryFor, readinessAt } from '../../engine/readinessAt';
import { computeReadinessLearning } from '../../engine/readinessLearning';
import { dayStrain, strainStatus } from '../../engine/strain';
import { buildStrainTarget, ensureStrainTarget, withPlannedStrain } from '../../engine/strainTarget';
import { acceptedCompanionLoad, companionTrainedDates, withExtraLoad } from '../../engine/companionLoad';
import { generateCompanionSession } from '../../engine/generateSession';
import { estimatePlannedStrain, planFit } from '../../engine/plannedStrain';
import { learnStrain } from '../../engine/strainLearning';
import { getReadinessCheckForDate } from '../../engine/readiness';
import { dayAdvice } from '../../engine/dayAdvice';
import { getActivePainFlags, PAIN_AREA_LABEL } from '../../engine/painFlags';
import { isRestMarked, withRestMarked, withRestUnmarked } from '../../engine/restDays';
import { describeSkipped } from '../../engine/sessionParts';
import { RexCorner } from './RexCorner';
import {
  buildRexSuggestions,
  NUTRITION_HOUR,
  NUTRITION_LOW,
  dismissSuggestion,
  loadRexMemory,
  pickRexSuggestion,
  saveRexMemory,
  wasTyped,
  weekRangeText,
  withTyped,
  type RexMemory,
  type RexTarget,
} from './rexDashboard';
import { buildOpenItems } from '../objetivos/openItems';
import { MyWeek, type WeekView } from './MyWeek';
import { STRENGTH_METHOD_LABEL } from '../../engine/strengthPrograms';
import { summarizeCompanionEntry } from '../../engine/companionSummary';
import { resolveMovementDisplayName } from '../../data/movements';
import { BodyPanel } from './BodyPanel';
import { MarksContent } from './MarksContent';
import { LiftBalanceExtras, LiftResponseExtras } from '../scanner/extras';
import { ScanLevelPanel } from '../scanner/ScanLevelPanel';
import { scanStatus } from '../../engine/scanStatus';
import { ScannerCard } from '../scanner/ScannerCard';
import { SleepMini } from './SleepMini';
import { NutritionMini } from './NutritionMini';
import { RecoveryMini } from './RecoveryMini';
import { TestsMini } from './TestsMini';
import { strapLink } from '../morning/strapLink';
import { recoveryNow } from '../../engine/recoveryNow';
import { ScannerScreen, type ScanView } from '../scanner/ScannerScreen';
import { buildLevelCard } from './myLevelModel';
import { previewSession } from './upcomingSession';
import { computeLevel } from '../../engine/levelCategories';
import { applyGoalAdjustment, buildWeeklyReview, withWeekReviewed, type WeeklyReview } from './weeklyReview';
import { applyMacroReview, withMacroWeekReviewed } from '../../engine/macroReview';
import { resolveTodaySession } from './todaySession';
import { restoreSkipped } from '../planificacion/skipStore';
import type { StrainView } from './StrainRing';
import { isoDiffDays, toLocalIsoDate } from '../../engine/periodization';
import { BalanceBox, DayRing } from './DayRing';
import { buildDayEnergy, isTraining, usualTrainingHour } from './dayEnergy';
import { buildDayCurve } from '../../engine/dayCurve';
import { buildStrapBlock } from '../../engine/strapDay';
import { useStrapDay } from './useStrapDay';
import { clampEnergy, DAY_DRAIN_TO, dayDrain } from '../../engine/energy';
import { MobilitySuggestion } from './MobilitySuggestion';
import { shiftIso } from '../../engine/energy';
import { MOBILITY_ZONE_LABEL, type MobilityZone } from '../../data/mobility';
import { activePainAreas, mobilitySeed, restRoutine, sessionPatterns, suggestMobilityZones } from '../../engine/mobility';
import { MorningCard, NightCard } from './EnergyCards';
import { CheckinHero, DayVerdict } from './DayVerdict';
import { WeekRibbon } from './WeekRibbon';
import { YearCalendar } from './YearCalendar';
import { WeekDayModal } from '../planificacion/WeekDayModal';
import { DaySheet } from './DaySheet';
import { WorkoutSheet } from './WorkoutSheet';
import { explainEnergy } from '../../engine/explainNumbers';
import { explainDone, explainEffort, explainLoad, explainObjective, explainPlanned, explainReadiness, type ExplainId } from '../../engine/explainNumbers';
import { explanationToAnswer, ringQuestion } from './rexRing';
import { dayBalance } from '../../engine/dayBalance';
import { macroChip } from './dayHeader';
import { dayAnswer, type AskAnswer } from './rexAsk';
import { applyWeekPlan, routeAsk, undoWeekChange } from './rexAskRouter';
import { WeekMoveCard } from './WeekMoveCard';
import { weekMoveSuggestion, weekMoveTitle } from './rexWeekMove';
import { shortSessionLabel } from './rexMove';
import { proposeWeekMove, type WeekMoveProposal } from '../../lib/weekCoach';
import { loadWeekMoveMemory, saveWeekMoveMemory, withWeekMoveStatus, type WeekMoveMemory, type WeekMoveStatus } from '../../lib/weekMoveMemory';
import { describeDayForAsk } from './rexAskDay';
import { markRingHintSeen, ringHintSeen } from '../../lib/ringHint';
import { DayHeader, DaySelector, dayLabel, ringDayLabel, shiftDay, useDaySwipe } from './DashNav';
import { DayRows } from './DayRows';
import { dayWodLabels, dayWodResults } from './heartDay';
import { dayHeart } from '../../engine/wodHeart';
import { recoverySentence } from '../../engine/heartRecovery';
import { wodHeart } from '../../lib/wodHeartRecorder';
import { PartGuard } from '../shell/PartGuard';
import { buildSessionCard } from './sessionCardModel';
import { RexGuide } from './RexGuideSlot';
import { guideOptions, loadGuideSeen, pickGuide, saveGuideSeen, type GuideId } from './rexGuide';
import { ActivityScreen, type ActivityScreenProps } from './ActivityScreen';
import { buildActivityDetail } from './activityDetail';
import { nutritionPct, type NutritionSummary } from './nutritionSummary';
import { FormScreen, type FormChip } from './FormScreen';
import { LoadPanel } from './LoadPanel';
import { wodCategoryNeed } from '../../engine/levelCategories';
import { classifyNutritionDay } from '../../engine/nutritionPlan';
import { dayTarget, eatenFor } from '../nutricion/nutritionData';
import { buildPastDayView, buildReadinessSeries, buildTrendPoints } from './pastDay';
import { WeekTrendCard } from './WeekTrendCard';
import { TrainingDiary } from './TrainingDiary';
import { SleepTab } from './SleepHabits';
import { StrainDetail } from './StrainRing';
import { PreparationTab } from './PreparationTab';
import { ConsistencyDetail } from './ConsistencyDetail';
import { computeYearConsistency } from '../../engine/yearConsistency';
import { TrainingHeatmap } from './TrainingHeatmap';
import { VolumeContent } from './VolumeSummaryModal';
import { ThemeToggle } from '../shell/ThemeToggle';
import { computeImbalances } from '../../engine/imbalances';
import { hrvLogWith } from '../../engine/hrv';
import { REX_HINTS } from './rexHints';
import type { AthleteProfile, DayWorkout, MobilityLogEntry, NightFeel, Goal } from '../../data/athlete/types';
import type { MarkKey } from './rexMarks';
import { competitionToClose, nextCompetitionGoal } from '../../engine/postCompetition';
import { handoff } from '../../lib/handoff';
import { toast } from '../../lib/toast';
import { readSkippedSession, writeSkippedSession } from '../../lib/skippedSession';
import { isRecoveryBlock } from '../../engine/energyBonus';
import { appNav } from '../../lib/appNav';
import { buildSessionSummaryData, e1rmSuggestionKey, summaryHighlight, type E1rmSuggestion } from '../../engine/sessionSummary';
import { resetUpcomingSessions } from '../../lib/sessionCacheReset';
import { removeMobilityEntry, removeWorkoutEntry, saveMobilityEntry, saveWorkoutEntry } from './workoutStore';
import { TestResultCard } from '../planificacion/LevelTestCards';
import { dropTestDaySessions } from '../planificacion/testActions';
import { addSubirPrGoal } from './rexAnalysis';
import { Movilidad } from '../movilidad/Movilidad';
import { Modal } from '../shell/Modal';
import { MoreMenu } from './MoreMenu';
import { TomorrowRow } from './TomorrowRow';
import { NutritionModal } from './NutritionModal';


/** Desde esta hora sale la pregunta de cómo acabas el día. */
const NIGHT_FROM_HOUR = 20;
/** La hora de ahora, en horas («19,5» = las 19:30). */
const hourNow = (): number => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

interface DashboardProps {
  onNavigateToPlanificacion: () => void;
  onNavigateToObjetivos: (section?: 'perfil') => void;
  onNavigateToNutricion: () => void;
  /** Abre la tarjeta de la mañana (hacer o corregir el check-in de hoy). */
  onOpenMorning: () => void;
}

export function Dashboard({ onNavigateToPlanificacion, onNavigateToObjetivos, onNavigateToNutricion, onOpenMorning }: DashboardProps) {
  const [history, setHistory] = useState(() => athleteRepository.getHistory());
  // Al abrir el Dashboard se fija el objetivo de esfuerzo de hoy (si aún no lo estaba): idempotente.
  const [profile, setProfile] = useState(() => ensureStrainTarget(athleteRepository.getProfile(), history, toLocalIsoDate(new Date())));
  // Se guarda en un efecto, no al pintar: `saveProfile` avisa al indicador de sincronización, que cambia su estado en el acto.
  // Tiene que ir antes del efecto que anota el esfuerzo previsto, porque ese parte del objetivo ya guardado.
  useEffect(() => {
    const current = athleteRepository.getProfile();
    const next = ensureStrainTarget(current, athleteRepository.getHistory(), toLocalIsoDate(new Date()));
    if (next !== current) athleteRepository.saveProfile(next);
  }, []);
  const [bodyweightLog, setBodyweightLog] = useState(() => athleteRepository.getBodyweightLog());
  // «Historial»: una sola ventana con tres pestañas (Diario, Constancia y Volumen). Se abre con la tesela «Historial», con «mi historial» en la caja de Rex o desde otra pantalla.
  const [trainingView, setTrainingView] = useState<'diario' | 'constancia' | 'volumen' | null>(() => {
    const act = handoff.peek('dash-act');
    return act === 'historial' ? 'diario' : act === 'constancia' || act === 'volumen' ? act : null;
  });
  const [showNutrition, setShowNutrition] = useState(false);
  /** La ventana «Más» del botón de la cabecera (historial, marcas y peso). */
  const [showMore, setShowMore] = useState(false);
  // Lo que otra pantalla deja dicho al llegar: «Mi perfil» abre el Escáner en «Nivel»; «Mis marcas» abre esa ventana (con un levantamiento desplegado si viene).
  const [handed] = useState<string | null>(() => handoff.peek('analisis-tab'));
  const handedMarks = handed === 'marcas' || handed?.startsWith('marcas:') ? { key: (handed.split(':')[1] as MarkKey | undefined) ?? null } : null;
  /** La ventana «Mis marcas» (con el levantamiento que sale desplegado) o «Mi peso»; null: ninguna. */
  const [levelWindow, setLevelWindow] = useState<{ kind: 'marcas'; mark: MarkKey | null } | { kind: 'peso' } | null>(handedMarks ? { kind: 'marcas', mark: handedMarks.key } : null);
  const openMarks = (mark: MarkKey | null = null) => setLevelWindow({ kind: 'marcas', mark });
  const openWeight = () => setLevelWindow({ kind: 'peso' });
  /** La pantalla «Escáner» abierta por uno de sus chips (null: cerrada). */
  const [scanner, setScanner] = useState<ScanView | null>(handed === 'perfil' ? 'nivel' : null);
  useEffect(() => {
    handoff.take('analisis-tab');
  }, []);
  /** La pantalla «Tu forma» abierta por uno de sus apartados (null: cerrada). */
  const [formChip, setFormChip] = useState<FormChip | null>(null);
  const [showDayDetail, setShowDayDetail] = useState(false);
  const [showMobility, setShowMobility] = useState(false);
  /** La movilidad propuesta de un día de descanso: el módulo se abre con la rutina ya armada. */
  const [mobilityPreset, setMobilityPreset] = useState<{ zones: MobilityZone[]; minutes: number } | undefined>(undefined);
  /** La pantalla del entreno hecho: la sesión y, debajo, la del programa de fuerza del día elegido. */
  // Se abre sola cuando Planificación manda aquí a ver el resumen («Ver resumen» de Rex tras cerrar la sesión).
  const [showDone, setShowDone] = useState(() => handoff.peek('dash-act') === 'resumen');
  useEffect(() => {
    handoff.take('dash-act');
  }, []);
  /** La pregunta que se hizo a Rex tocando un aro (con su respuesta): abre el panel de Rex. */
  const [ringAsk, setRingAsk] = useState<{ id: number; question: string; answer: AskAnswer } | null>(null);
  /** Sugerencias de 1RM de hoy que se dijo «Ahora no»: no vuelven a salir en esta visita. */
  const [dismissedE1rm, setDismissedE1rm] = useState<string[]>([]);
  /** «Mi semana» abierta: el botón elegido y la revisión de la pasada, guardada aquí porque al darla por vista deja de existir como pendiente. */
  const [weekWindow, setWeekWindow] = useState<{ view: WeekView; review: WeeklyReview | null } | null>(null);
  // El coach propone mover un día de la semana según la energía con la que llegas (ver `lib/weekCoach.ts`): la ficha y lo que se hizo ya esta semana.
  // La propuesta abierta se guarda aparte: al aplicarla (o dejarla) deja de salir en Rex, pero la ficha sigue abierta para enseñar «Hecho» y «Deshacer».
  const [openWeekMove, setOpenWeekMove] = useState<WeekMoveProposal | null>(null);
  const [weekMoveMemory, setWeekMoveMemory] = useState<WeekMoveMemory>(() => loadWeekMoveMemory(typeof window !== 'undefined' ? window.localStorage : null));
  // Día que se está mirando (hoy por defecto).
  // Se abre en ese día si Planificación manda aquí a mirar uno ya hecho (la tira de la semana): `dia:yyyy-mm-dd`. Un día futuro o mal escrito no vale.
  /** El día de la tira de la semana cuya ventana está abierta (uno que falta o uno pasado sin apuntar). */
  const [weekDay, setWeekDay] = useState<Date | null>(null);
  /** El calendario del año, abierto desde las fechas de la semana. */
  const [showYear, setShowYear] = useState(false);
  const closeYear = useCallback(() => setShowYear(false), []);
  /** La hoja del día abierta (sobre el día elegido). */
  const [daySheet, setDaySheet] = useState(false);
  const [dayIso, setDayIso] = useState(() => {
    const today = toLocalIsoDate(new Date());
    const act = handoff.peek('dash-act');
    const wanted = act?.startsWith('dia:') ? act.slice(4) : null;
    return wanted && /^\d{4}-\d{2}-\d{2}$/.test(wanted) && wanted <= today ? wanted : today;
  });
  // Rex avisa de que los aros se tocan (globo de la esquina + latido de los aros) hasta el primer toque; no vuelve.
  const [guideHere, setGuideHere] = useState<GuideId | null>(null);
  const [guideLeft, setGuideLeft] = useState<GuideId | null>(null);
  const [guideSpent, setGuideSpent] = useState(false);
  const [ringHintPending, setRingHintPending] = useState(() => !ringHintSeen(typeof window !== 'undefined' ? window.localStorage : null));
  const markRingHint = () => {
    setRingHintPending(false);
    markRingHintSeen(typeof window !== 'undefined' ? window.localStorage : null);
  };
  // Deslizar el dedo sobre el anillo cambia de día (también están las flechas de arriba).
  const swipe = useDaySwipe((delta) => setDayIso((cur) => shiftDay(cur, delta, toLocalIsoDate(new Date()))));

  // Los días en que solo hiciste el programa de fuerza también cuentan como entrenados (calendario y días del año).
  const trainedDates = useMemo(() => [...new Set([...(profile.trainingDatesLog ?? []), ...companionTrainedDates(profile)])], [profile.trainingDatesLog, profile.companionLog, profile.workouts]);
  const stats = useMemo(() => getMonthlyStats(history, trainedDates), [history, trainedDates]);
  // La carga y el esfuerzo cuentan también el programa de fuerza que convive con el macro (Texas): ver `engine/companionLoad.ts`. Lo que aprende el coach de tus aciertos sigue con el historial del macro solo.
  const loadHistory = useMemo(() => withExtraLoad(profile, history), [history, profile.companionLog, profile.workouts]);
  // La carga acumulada cuenta todos los días de entreno (también los de solo programa de fuerza), igual que la preparación.
  const engineLoad = useMemo(() => loadHistoryFor(profile, history), [history, profile.companionLog, profile.workouts]);
  const acwr = useMemo(() => computeAcwr(engineLoad), [engineLoad]);
  const acwrTrend = useMemo(() => getAcwrTrend(engineLoad), [engineLoad]);
  const todayIso = toLocalIsoDate(new Date());
  // Lo primero que ve el Escáner en ti, para la frase de su tarjeta.
  const scannerStatus = useMemo(() => scanStatus(profile, history, todayIso), [profile, history, todayIso]);
  const imbalanceGroups = useMemo(() => computeImbalances(profile.prs, profile.variantPrs, history), [profile.prs, profile.variantPrs, history]);
  const weekCount = useMemo(() => computeWeekCount(profile, history, new Date()), [profile, history]);
  const yearConsistency = useMemo(() => computeYearConsistency(profile, history, new Date()), [profile, history]);
  // La revisión de la semana pasada con Rex (de lunes a miércoles, hasta darla por vista).
  const weeklyReview = useMemo(() => buildWeeklyReview(profile, history, new Date()), [profile, history]);
  // «Tu semana» en «Más»: la última semana completa, a cualquier hora, la hayas repasado ya o no.
  const anytimeReview = useMemo(() => buildWeeklyReview(profile, history, new Date(), { anytime: true }), [profile, history]);

  // --- Métricas del Análisis: solo lo que ya se calcula en algún sitio de la app, ninguna inventada. ---
  // Fuerza relativa: el total de los tres grandes (sentadilla, banca, peso muerto) en veces tu peso corporal.
  const latestBodyweightKg = [...bodyweightLog].sort((a, b) => a.date.localeCompare(b.date)).pop()?.kg;
  const strengthTotalKg = profile.prs.backSquat + profile.prs.benchPress + profile.prs.deadlift;
  const strengthRatio = latestBodyweightKg ? strengthTotalKg / latestBodyweightKg : null;
  // Nota de preparación: el check-in más tu carga y cómo te salen las sesiones (ver `computeReadinessScore`).
  const readiness = readinessAt(profile, history, new Date());
  const readinessLearning = computeReadinessLearning(profile.readinessLog, history);
  const todayStrain = dayStrain(loadHistory.find((h) => h.date === todayIso));
  const strainTarget = profile.strainTargets?.[todayIso] ?? buildStrainTarget(profile, loadHistory, todayIso);
  const strainState = strainStatus(todayStrain, strainTarget);
  const todaySession = useMemo(() => resolveTodaySession(profile, history, todayIso), [profile, history, todayIso]);
  // El resumen de la sesión de hoy (ya hecha): lo que decide el coach, el PR, las sugerencias de 1RM y la racha, desde lo guardado.
  const todayEntry = useMemo(() => history.find((h) => h.date === todayIso), [history, todayIso]);
  const todayCached = useMemo(() => (todayEntry ? athleteRepository.getCachedSession(todayIso) : null), [todayEntry, todayIso]);
  const summaryData = useMemo(
    () => (todayEntry && todayCached ? buildSessionSummaryData({ session: todayCached, entry: todayEntry, profile, history, now: new Date() }) : null),
    [todayEntry, todayCached, profile, history],
  );
  const e1rmSuggestions = useMemo(() => (summaryData ? summaryData.e1rmSuggestions.filter((s) => !dismissedE1rm.includes(e1rmSuggestionKey(s))) : []), [summaryData, dismissedE1rm]);
  function confirmE1rm(s: E1rmSuggestion) {
    const next = s.target.kind === 'variant' ? { ...profile, variantPrs: { ...profile.variantPrs, [s.target.key]: s.estimatedKg } } : { ...profile, prs: { ...profile.prs, [s.target.key]: s.estimatedKg } };
    athleteRepository.saveProfile(next);
    setProfile(next);
    // Sin esto, el punto débil y el progreso de un objetivo (que leen testLoadKg del historial y no los PRs) no verían esta subida real.
    athleteRepository.updateHistoryTestLoad(todayIso, s.estimatedKg);
    toast.show(`PR de ${s.movementName} actualizado a ${s.estimatedKg} kg`);
  }
  const dismissE1rm = (s: E1rmSuggestion) => setDismissedE1rm((prev) => [...prev, e1rmSuggestionKey(s)]);
  const strainLearned = useMemo(() => learnStrain(profile, history, todayIso), [profile, history, todayIso]);
  // La sesión del programa que has aceptado hacer hoy se suma al esfuerzo previsto (el anillo y el aviso de «se pasa» cuentan con ella).
  const companionExtra = useMemo(() => acceptedCompanionLoad(profile, todayIso, (p) => generateCompanionSession(profile, history, p, todayIso, { neutral: true })), [profile, history, todayIso]);
  const plannedStrain = useMemo(
    () => (todaySession ? estimatePlannedStrain(todaySession, history, strainLearned.bias, companionExtra) : null),
    [todaySession, history, strainLearned.bias, companionExtra],
  );
  // Antes de entrenar se anota el esfuerzo previsto en el objetivo de hoy (lo último que se vio, tras el check-in y los ajustes): al cerrar
  // el día sirve para contar "partías con X y has hecho Y". Una vez entrenado ya no se toca.
  const plannedNow = plannedStrain?.strain ?? null;
  useEffect(() => {
    if (todayStrain !== null) return;
    const current = athleteRepository.getProfile();
    const next = withPlannedStrain(current, todayIso, plannedNow);
    if (next === current) return;
    athleteRepository.saveProfile(next);
    setProfile((prev) => ({ ...prev, strainTargets: next.strainTargets }));
  }, [todayStrain, todayIso, plannedNow]);
  const strainView: StrainView = {
    target: strainTarget,
    planned: plannedStrain,
    fit: plannedStrain ? planFit(plannedStrain, strainTarget) : null,
    real: todayStrain,
    status: strainState,
    learning: strainLearned,
  };
  // El día elegido en el selector: hoy usa lo de hoy (con la sesión prevista); un día pasado se reconstruye con lo que se sabía esa mañana.
  const isToday = dayIso === todayIso;
  // Las sesiones del programa de fuerza que convive con el macro, hechas o saltadas el día elegido.
  const dayCompanion = (profile.companionLog ?? []).filter((e) => e.date === dayIso);
  const pastView = useMemo(() => (isToday ? null : buildPastDayView(profile, loadHistory, dayIso, strainLearned)), [isToday, profile, loadHistory, dayIso, strainLearned]);
  const shown = pastView ?? { readiness, acwr, trend: acwrTrend, strain: strainView, entry: loadHistory.find((h) => h.date === todayIso) };
  // Con qué se partió el día elegido (el previsto anotado), para el balance al cerrarlo.
  const dayStart = { planned: profile.strainTargets?.[dayIso]?.planned ?? null };
  // Nutrición del día elegido: lo apuntado en el diario frente a lo que toca (proteína e hidratos), si hay peso para calcularlo.
  const nutrition = useMemo<NutritionSummary | null>(() => {
    if (!latestBodyweightKg) return null;
    const prefs = profile.nutritionPrefs;
    const dayEntry = history.find((h) => h.date === dayIso);
    const daySession = isToday ? (todaySession ?? athleteRepository.getCachedSession(dayIso)) : profile.sessionCache?.[dayIso];
    const dayType = daySession ? classifyNutritionDay(daySession) : dayEntry ? 'normal' : 'descanso';
    const target = dayTarget(dayType, latestBodyweightKg, dayIso);
    const eaten = eatenFor(prefs, dayIso);
    // Un día pasado sin nada apuntado no muestra la fila (un 0 % no dice nada).
    if (!isToday && eaten.count === 0) return null;
    return { protein: { done: eaten.protein, target: target.protein }, carbs: { done: eaten.carbs, target: target.carbs } };
  }, [latestBodyweightKg, profile.nutritionPrefs, profile.sessionCache, history, dayIso, isToday, todaySession]);
  const nutritionPercent = nutrition ? nutritionPct(nutrition) : null;
  // Datos de las gráficas de «Tu forma» (solo se calculan al abrirla).
  // Los datos de la tendencia (apartado Carga): se calculan al dibujarla, para el rango que se pida. Hoy lleva el esfuerzo previsto.
  const plannedToday = strainView.planned?.strain ?? null;
  const buildTrend = useCallback((days: number, offsetDays = 0) => buildTrendPoints(profile, loadHistory, dayIso, todayIso, days, plannedToday, offsetDays), [profile, loadHistory, dayIso, todayIso, plannedToday]);
  const readinessSeries = useMemo(() => (formChip !== null ? buildReadinessSeries(profile, loadHistory, dayIso, 14) : []), [formChip, profile, loadHistory, dayIso]);
  const todayReadiness = getReadinessCheckForDate(profile.readinessLog ?? [], todayIso);
  // Descanso elegido ("Hoy descanso"): se guarda en el perfil y se ve en el consejo, en la cinta de la semana y en el cumplimiento.
  const restMarked = isRestMarked(profile.restDates, todayIso);
  // «Hoy no la hago»: la sesión de recuperación activa de hoy, dejada de lado (solo esconde su minitarjeta; el día no pasa a ser descanso).
  const [skippedDay, setSkippedDay] = useState<string | null>(() => readSkippedSession());
  const recoveryPending = isToday && !todayEntry && Boolean(todaySession?.blocks.some((b) => b.block === 'wod' && isRecoveryBlock(b)));
  const recoverySkipped = recoveryPending && skippedDay === todayIso;
  function skipRecovery() {
    writeSkippedSession(todayIso);
    setSkippedDay(todayIso);
    toast.show('Recuperación activa quitada de hoy', {
      action: {
        label: 'Deshacer',
        run: () => {
          writeSkippedSession(null);
          setSkippedDay(null);
        },
      },
    });
  }
  /** Guarda un cambio que solo mueve la energía de mañana (descanso, movilidad): la sesión de hoy se queda como está. */
  function saveForTomorrow(next: AthleteProfile) {
    athleteRepository.saveProfile(next);
    resetUpcomingSessions(shiftIso(todayIso, 1));
    setProfile(athleteRepository.getProfile());
  }
  function toggleRest() {
    const current = athleteRepository.getProfile();
    saveForTomorrow(restMarked ? withRestUnmarked(current, todayIso) : withRestMarked(current, todayIso));
  }
  /** Marca o quita el descanso de cualquier día (hoy o pasado). */
  function setRestFor(iso: string, on: boolean) {
    const current = athleteRepository.getProfile();
    saveForTomorrow(on ? withRestMarked(current, iso) : withRestUnmarked(current, iso));
  }
  /** Un día de la tira: hoy y los pasados abren la hoja del día; los que aún no han llegado, su sesión prevista. */
  function openDay(date: Date) {
    const iso = toLocalIsoDate(date);
    if (iso <= todayIso) {
      setDayIso(iso);
      setDaySheet(true);
    } else setWeekDay(date);
  }
  // La revisión de las 4 semanas: al abrir el aviso deja de salir y se lleva a Objetivos → Perfil, donde se da por vista.
  function openEmphasisReview() {
    const current = athleteRepository.getProfile();
    if (current.emphasisPlan?.review && !current.emphasisPlan.review.noticed) {
      const next = { ...current, emphasisPlan: { ...current.emphasisPlan, review: { ...current.emphasisPlan.review, noticed: true } } };
      athleteRepository.saveProfile(next);
      setProfile(next);
    }
    onNavigateToObjetivos('perfil');
  }
  // El consejo de hoy: lee lo mismo que los anillos y el semáforo del coach, así que nunca los contradice.
  // La categoría de «Tu nivel» que conviene completar (el coach también la tiene en cuenta al elegir el WOD).
  const wodNeed = useMemo(() => wodCategoryNeed(profile, history, todayIso), [profile, history, todayIso]);
  // La frase de recuperación se rehace cada vez que la pulsera guarda un trozo más de la curva.
  useSyncExternalStore(wodHeart.subscribe, wodHeart.snapshot, wodHeart.snapshot);
  const advice = dayAdvice({
    restMarked,
    session: todaySession,
    hasCheckIn: Boolean(todayReadiness),
    prep: readiness.total,
    level: readiness.level,
    loadZone: acwr.acwr !== null && !acwr.coldStart ? acwr.zone : null,
    hrvLow: todayReadiness?.hrvVs === 'bajo' || readiness.hrv.hrPenalty > 0,
    painAreas: getActivePainFlags(profile.painFlags, todayIso).map((f) => f.area),
    fit: strainView.planned && strainView.fit ? { kind: strainView.fit.fit, planned: strainView.planned.strain, diff: strainView.fit.diff } : null,
    target: strainTarget,
    withProgram: companionExtra !== null,
    done: todayEntry ? { real: todayStrain, status: strainState, recovery: recoverySentence(athleteRepository.getProfile().wodHeartLog, todayIso) } : null,
  });

  // La hora de ahora (cada 5 minutos): el gasto del día hace bajar la energía que se enseña a lo largo del día.
  const [nowHour, setNowHour] = useState(hourNow);
  useEffect(() => {
    const id = window.setInterval(() => setNowHour(hourNow()), 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);
  // Lo que ha medido la pulsera ese día (Zepp → Intervals): actividades y pasos. Solo informa.
  const strapDay = useStrapDay(dayIso, isToday ? 10 * 60 * 1000 : null);
  // El día elegido contado en energía: con cuánta saliste, lo que resta cada cosa y lo que queda (ver `dayEnergy.ts`).
  const dayMacroSession = isToday ? (todayEntry ? todayCached : todaySession) : (profile.sessionCache?.[dayIso] ?? null);
  const dayEnergyInput = {
    profile,
    history,
    dateIso: dayIso,
    morning: (pastView?.readiness ?? readiness).total,
    session: dayMacroSession ?? null,
    plannedSession: isToday && !todayEntry && !recoverySkipped && todaySession ? estimatePlannedStrain(todaySession, history, strainLearned.bias, null) : null,
    plannedProgram: isToday ? companionExtra : null,
    workLog: athleteRepository.getWorkLog(),
    // Hoy, la hora de ahora; un día pasado, el gasto entero; uno futuro, nada.
    hour: isToday ? nowHour : dayIso > todayIso ? 0 : DAY_DRAIN_TO,
  };
  const dayEnergy = buildDayEnergy(dayEnergyInput);
  /** Lo que restaría un entreno aún sin guardar: la misma cuenta que luego sale en su fila. */
  function workoutCost(draft: DayWorkout) {
    const workouts = [...(profile.workouts ?? []).filter((w) => w.id !== draft.id), draft];
    const day = buildDayEnergy({ ...dayEnergyInput, profile: { ...profile, workouts } });
    return day.items.find((i) => i.workoutId === draft.id)?.cost ?? 0;
  }
  /** Lo que sumaría una movilidad aún sin guardar (con el tope del día). */
  function mobilityGain(draft: MobilityLogEntry) {
    const mobilityLog = [...(profile.mobilityLog ?? []).filter((m) => m.id !== draft.id), draft];
    const day = buildDayEnergy({ ...dayEnergyInput, profile: { ...profile, mobilityLog } });
    return day.items.find((i) => i.mobilityId === draft.id)?.gain ?? 0;
  }
  /** «Añadir entreno»: null cerrada; `editing` o `mobility` es lo que se corrige. */
  const [workoutSheet, setWorkoutSheet] = useState<{ editing: DayWorkout | null; mobility?: MobilityLogEntry } | null>(null);
  /** Hoy marcado como descanso y sin haber entrenado: la sesión se aparta y se propone movilidad. */
  const trainedOnDay = dayEnergy.items.some((i) => i.done && isTraining(i));
  const resting = isToday && restMarked && !trainedOnDay;
  function saveMobility(entry: MobilityLogEntry, message: string) {
    setProfile(saveMobilityEntry(todayIso, entry));
    setWorkoutSheet(null);
    toast.show(message);
  }
  function deleteMobility(id: string) {
    const { profile: next, undo } = removeMobilityEntry(todayIso, id);
    setProfile(next);
    setWorkoutSheet(null);
    toast.show('Movilidad borrada', undo ? { action: { label: 'Deshacer', run: () => setProfile(undo()) } } : {});
  }
  function saveWorkout(workout: DayWorkout, message: string) {
    setProfile(saveWorkoutEntry(todayIso, workout));
    setWorkoutSheet(null);
    toast.show(message);
  }
  function deleteWorkout(id: string) {
    const { profile: next, undo } = removeWorkoutEntry(todayIso, id);
    setProfile(next);
    setWorkoutSheet(null);
    toast.show('Actividad borrada', undo ? { action: { label: 'Deshacer', run: () => setProfile(undo()) } } : {});
  }
  function saveNight(feel: NightFeel) {
    const current = athleteRepository.getProfile();
    const nightLog = [...(current.nightLog ?? []).filter((n) => n.date !== todayIso), { date: todayIso, feel }];
    saveForTomorrow({ ...current, nightLog });
  }
  /** La movilidad que se propone hoy que descansas: las zonas salen de tus agujetas, tus prioridades y lo que entrenaste ayer. */
  function mobilitySuggestion() {
    const yesterday = profile.sessionCache?.[shiftIso(todayIso, -1)] ?? null;
    const suggestions = suggestMobilityZones({ patterns: sessionPatterns(yesterday), soreZones: todayReadiness?.soreZones, focus: profile.mobilityFocus });
    const painAreas = activePainAreas(profile, todayIso);
    const routineFor = (minutes: number) => restRoutine({ suggested: suggestions.map((s) => s.zone), minutes, painAreas, seed: mobilitySeed(todayIso) });
    // Se nombran las tres primeras, que son las que lo piden.
    const names = routineFor(15).zones.slice(0, 3).map((z, i) => (i === 0 ? MOBILITY_ZONE_LABEL[z] : MOBILITY_ZONE_LABEL[z].toLowerCase()));
    return (
      <MobilitySuggestion
        zones={names.join(', ')}
        why={suggestions.some((x) => x.why.startsWith('agujetas')) ? 'por tus agujetas' : suggestions[0]?.why}
        gainFor={(minutes) => {
          const routine = routineFor(minutes);
          return mobilityGain({ id: 'propuesta', date: todayIso, purpose: 'movilidad', zones: routine.zones, minutes: routine.minutes, exercises: 0 });
        }}
        onStart={(minutes) => {
          setMobilityPreset({ zones: routineFor(minutes).zones, minutes });
          setShowMobility(true);
        }}
      />
    );
  }
  /** Lo que enseña la pantalla del entreno del día elegido (solo se calcula al abrirla). */
  function activityScreen(): Omit<ActivityScreenProps, 'onClose'> {
    // La sesión tal como se registró, sin la carga del programa sumada (esa sale aparte).
    const entry = history.find((h) => h.date === dayIso);
    const session = (isToday ? athleteRepository.getCachedSession(dayIso) : profile.sessionCache?.[dayIso]) ?? null;
    const item = dayEnergy.items.find((i) => i.kind === 'sesion' && i.done);
    const detail = entry ? buildActivityDetail({ entry, session, history, profile, workLog: athleteRepository.getWorkLog() }) : null;
    const date = new Date(`${dayIso}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
    return {
      backLabel: dayLabel(dayIso, todayIso),
      title: item?.name ?? 'Programa de fuerza',
      subtitle: [item?.detail, date].filter(Boolean).join(' · '),
      ...(entry ? { stats: { cost: item?.cost ?? null, gain: item?.gain, rpe: entry.rpe, minutes: entry.durationMin, rx: detail?.wods.some((w) => w.result) ? (entry.rxOrScaled === 'rx' ? 'Rx' : 'Escalado') : null } } : {}),
      effort: dayEnergy.items.some((i) => i.done) ? { value: dayEnergy.effort, low: shown.strain.target.low, high: shown.strain.target.high } : null,
      detail,
      test: entry && session?.levelTest ? <TestResultCard profile={profile} history={history} testKey={session.levelTest.key} date={dayIso} /> : null,
      programs: dayCompanion.map((c) => {
        const method = (profile.strengthPrograms ?? []).find((p) => p.id === c.programId)?.method;
        return { ...summarizeCompanionEntry(c, resolveMovementDisplayName), method: method ? STRENGTH_METHOD_LABEL[method] : null };
      }),
      ...(isToday
        ? {
            today: {
              session,
              summary: summaryData,
              suggestions: e1rmSuggestions,
              onConfirm: confirmE1rm,
              onDismiss: dismissE1rm,
              onCorrect: entry
                ? () => {
                    setShowDone(false);
                    handoff.put('plan-act', 'corregir');
                    onNavigateToPlanificacion();
                  }
                : null,
            },
          }
        : {}),
    };
  }
  // La pregunta de la noche sale a partir de las 20:00 (o si ya la contestaste); de dónde sales, antes de entrenar.
  const askNight = isToday && dayEnergy.computed !== null && (new Date().getHours() >= NIGHT_FROM_HOUR || dayEnergy.nightFeel !== undefined);
  const showMorning = isToday && !askNight && todayReadiness !== undefined && !dayEnergy.items.some((i) => i.done);
  // La noche de ayer, como minitarjeta de «Tu día» (su desglose, al tocarla, sustituye a «De anoche a hoy»).
  // Cómo vas de recuperación hoy (solo hoy y solo con alguna medida).
  const recoveryToday = useMemo(() => (isToday ? recoveryNow(profile, history, todayIso) : null), [isToday, profile, history, todayIso]);
  // La noche del día elegido: también en un día pasado, si ese día hubo check-in con las horas.
  const dayCheck = isToday ? todayReadiness : getReadinessCheckForDate(profile.readinessLog ?? [], dayIso);
  const showSleep = dayCheck !== undefined && shown.readiness.energy?.sleepKnown === true;
  // Sin check-in, antes de la noche y sin nada hecho, lo primero del día es el check-in: es el bloque grande y la sesión espera pequeña.
  const needCheckin = isToday && !askNight && todayReadiness === undefined && !restMarked && !dayEnergy.items.some((i) => i.done);

  // La cabecera del chip «Nivel» del Escáner (solo cuenta hoy). Si algo de los datos la rompiera al calcularla, no sale en vez de romper el Resumen.
  const levelOpen = scanner === 'nivel';
  const levelCard = useMemo(() => {
    if (!levelOpen) return null;
    try {
      const level = computeLevel({ profile, history });
      const todayPlan = todaySession ?? athleteRepository.getCachedSession(todayIso);
      return { level, model: buildLevelCard({ profile, history, level, todayIso, todayPlan, sessionOn: (iso) => previewSession(profile, history, iso), readiness: readiness.total }) };
    } catch (error) {
      console.error('El resumen de tu nivel no se pudo calcular:', error);
      return null;
    }
  }, [levelOpen, profile, history, todayIso, todaySession, readiness.total]);

  // Rex, arriba del todo: qué toca ahora y atajos a los módulos. Lee lo mismo que el resto del Dashboard.
  const goalsBehind = useMemo(() => buildOpenItems(profile, history, todayIso).objetivos.filter((i) => i.chip.tone === 'warn').length, [profile, history, todayIso]);
  const lastWeightDate = bodyweightLog.reduce<string | null>((best, e) => (best === null || e.date > best ? e.date : best), null);
  const daysSinceWeight = lastWeightDate === null ? null : Math.max(0, Math.round((new Date(`${todayIso}T00:00:00`).getTime() - new Date(`${lastWeightDate}T00:00:00`).getTime()) / 86_400_000));
  const streak = useMemo(() => computeAdherenceStreak(profile, history, todayIso), [profile, history, todayIso]);
  const emphasisReviewNew = Boolean(
    profile.emphasisPlan?.review && !profile.emphasisPlan.review.seen && !profile.emphasisPlan.review.noticed && profile.emphasisPlan.review.entries.some((e) => e.decision !== 'esperar'),
  );
  // Se puede marcar hoy como descanso mientras haya sesión que descansar (o ya esté marcado) y no se haya entrenado.
  const canRest = isToday && todayStrain === null && (restMarked || (todaySession !== null && !todaySession.isRestDay));
  // El balance del día cerrado (previsto frente a hecho): Rex lo resume en una frase y el detalle se abre aparte.
  const dayBalanceNow = isToday
    ? dayBalance({ planned: dayStart.planned, real: shown.strain.real, target: shown.strain.target, status: shown.strain.status, isToday, prepMorning: null, prepNow: null })
    : null;
  const provisionalNext = nextCompetitionGoal(profile.goals, todayIso);
  // La propuesta del coach de mover un día fuerte a donde llegas mejor: una por semana (si se aplicó o se dejó para luego, no vuelve a salir).
  const weekMoveProposal = useMemo(() => {
    if (!isToday) return null;
    try {
      const found = proposeWeekMove(profile, history, todayIso, shortSessionLabel);
      return found && !weekMoveMemory[found.weekKey] ? found : null;
    } catch {
      return null;
    }
  }, [isToday, profile, history, todayIso, weekMoveMemory]);
  function markWeekMove(weekKey: string, status: WeekMoveStatus) {
    setWeekMoveMemory((prev) => {
      const next = withWeekMoveStatus(prev, weekKey, status);
      saveWeekMoveMemory(typeof window !== 'undefined' ? window.localStorage : null, next);
      return next;
    });
  }
  const rexList = buildRexSuggestions({
    // Mirando un día pasado, Rex habla de ese día y no de hoy.
    viewDay: isToday
      ? null
      : {
          iso: dayIso,
          label: dayIso === shiftDay(todayIso, -1, todayIso) ? 'Ayer' : `El ${ringDayLabel(dayIso, todayIso)}`,
          trained: Boolean(shown.entry),
          rested: isRestMarked(profile.restDates, dayIso),
          strain: shown.strain.real,
          low: shown.strain.target?.low ?? null,
          high: shown.strain.target?.high ?? null,
        },
    hour: new Date().getHours(),
    isToday,
    hasCheckIn: Boolean(todayReadiness),
    trainedToday: todayStrain !== null,
    hasSessionToday: todaySession !== null && !todaySession.isRestDay,
    restMarked,
    canRest,
    advice: isToday && todayStrain === null ? { lead: advice.lead, reason: advice.reason, tone: advice.tone, overTarget: strainView.fit?.fit === 'se-pasa' } : null,
    closing:
      isToday && todayStrain !== null
        ? {
            real: todayStrain,
            low: strainTarget.low,
            high: strainTarget.high,
            planned: dayStart.planned,
            status: strainState,
            notDone: describeSkipped(shown.entry?.skipped),
            hasDetail: dayBalanceNow !== null,
            hasSummary: summaryData !== null,
            highlight: summaryData ? summaryHighlight({ ...summaryData, e1rmSuggestions }) : null,
          }
        : null,
    weeklyReviewRange: weeklyReview ? weekRangeText(weeklyReview.from, weeklyReview.to) : null,
    competitionClosedDaysAgo: competitionToClose(profile.goals, todayIso)?.daysSince ?? null,
    provisionalCompetition: provisionalNext?.provisional
      ? { days: isoDiffDays(todayIso, provisionalNext.targetDate), dateText: new Date(`${provisionalNext.targetDate}T00:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '') }
      : null,
    weekMove: weekMoveProposal ? weekMoveSuggestion(weekMoveProposal, todayIso) : null,
    emphasisReviewPending: emphasisReviewNew,
    levelNeed: wodNeed ? { category: wodNeed.category, reason: wodNeed.reason } : null,
    nutritionPercent: isToday ? nutritionPercent : null,
    nutritionLeft: isToday && nutrition ? { protein: Math.max(0, nutrition.protein.target - nutrition.protein.done), carbs: Math.max(0, nutrition.carbs.target - nutrition.carbs.done) } : null,
    streak,
    goalsBehind,
    painLabels: getActivePainFlags(profile.painFlags, todayIso).map((f) => PAIN_AREA_LABEL[f.area]),
    daysSinceWeight,
  });
  const [rexMemory, setRexMemory] = useState<RexMemory>(() => loadRexMemory(typeof window !== 'undefined' ? window.localStorage : null));
  // Pasar a «la otra cosa» que Rex tiene que contar sin apartar la actual; se reinicia al cambiar de día.
  const [rexCursor, setRexCursor] = useState(0);
  useEffect(() => setRexCursor(0), [dayIso]);
  const rexPick = pickRexSuggestion(rexList, rexMemory, todayIso, rexCursor);
  // El globo fijo de Rex en el Dashboard: su frase del momento (estado del día y qué hacer), las cifras del objetivo y, mientras no hayas tocado
  // ningún aro, la pista de que se pueden tocar. Se pliega con la flechita, pero siempre está.
  function updateRexMemory(change: (m: RexMemory) => RexMemory) {
    setRexMemory((prev) => {
      const next = change(prev);
      if (next !== prev) saveRexMemory(typeof window !== 'undefined' ? window.localStorage : null, next);
      return next;
    });
  }
  /** La semana pasada que se repasa: la pendiente (lunes a miércoles) o, si no, la última completa. */
  const reviewable = weeklyReview ?? anytimeReview;
  /** Abre «Mi semana»: de lunes a miércoles, la pasada si no la has visto; el resto, la actual. */
  const openWeek = () => setWeekWindow({ view: weeklyReview ? 'pasada' : 'actual', review: reviewable });
  // «Mi semana» tocada desde otra pantalla: se llega aquí y se abre.
  const wantsWeek = useRef(handoff.peek('dash-act') === 'semana');
  useEffect(() => {
    if (wantsWeek.current) {
      wantsWeek.current = false;
      openWeek();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Un punto en el botón de Rex cuando algo pide mirar: revisión sin ver o nutrición floja por la tarde.
  const nutritionLow = isToday && nutritionPercent !== null && nutritionPercent < NUTRITION_LOW && new Date().getHours() >= NUTRITION_HOUR;
  const rexDots: RexTarget[] = [
    ...(nutritionLow ? (['nutricion'] as RexTarget[]) : []),
    ...(weeklyReview ? (['semana'] as RexTarget[]) : []),
  ];
  function runRexTarget(target: RexTarget) {
    switch (target) {
      case 'checkin':
        return onOpenMorning();
      case 'semana':
        return openWeek();
      case 'semana-mover':
        return weekMoveProposal && setOpenWeekMove(weekMoveProposal);
      case 'revision-enfasis':
        return openEmphasisReview();
      case 'historial':
        return setTrainingView('diario');
      case 'constancia':
        return setTrainingView('constancia');
      case 'volumen':
        return setTrainingView('volumen');
      // El Análisis abre en el Perfil (la rueda y las áreas); «Mi perfil» ya no es un botón aparte, pero «perfil» en la caja lleva al mismo sitio.
      case 'analisis':
      case 'perfil':
        return setScanner('nivel');
      case 'marcas':
        return openMarks();
      case 'objetivos':
        return onNavigateToObjetivos();
      case 'competicion-fecha':
        // Objetivos abre el asistente de Rex en la pregunta de la fecha de la competición.
        handoff.put('objetivos-asistente', 'fecha-competicion');
        return onNavigateToObjetivos();
      case 'competicion-cierre':
        // Objetivos abre directamente el asistente de Rex en el cierre de la competición.
        handoff.put('objetivos-asistente', 'competicion');
        return onNavigateToObjetivos();
      case 'nutricion':
        return setShowNutrition(true);
      case 'nutri-comida':
      case 'nutri-escanear':
        // Nutrición lo recoge al montarse: enfoca la caja «He comido…» o abre el escáner.
        handoff.put('nutri-act', target === 'nutri-escanear' ? 'scan' : 'comida');
        appNav.goTo('nutricion');
        return;
      case 'peso':
        return openWeight();
      case 'forma':
        return setFormChip('preparacion');
      case 'preparacion':
        return setFormChip('preparacion');
      case 'esfuerzo':
      case 'carga':
        return setFormChip('carga');
      case 'planificacion':
        return onNavigateToPlanificacion();
      case 'hoy':
        return setDayIso(todayIso);
      case 'descanso':
        return toggleRest();
      case 'detalle-dia':
        return setShowDayDetail(true);
      case 'resumen-sesion':
        return setShowDone(true);
      case 'movilidad':
        return setShowMobility(true);
    }
  }

  /** La hora de la sesión ya hecha (de cuándo se cerró y cuánto duró): con ella se casa lo que Zepp detectó. */
  const doneSession = dayEnergy.items.find((i) => i.kind === 'sesion' && i.done);
  const sessionWindow = doneSession && doneSession.start !== null ? { startHour: doneSession.start, endHour: doneSession.start + doneSession.minutes / 60 } : null;
  /** La curva del día y, antes de entrenar, con cuánta energía llegarías a la hora en que sueles hacerlo. */
  const pendingSession = dayEnergy.items.find((i) => !i.done && i.kind === 'sesion');
  const usualHour = isToday && pendingSession ? usualTrainingHour(history) : null;
  const plannedAt = usualHour !== null && usualHour > nowHour ? usualHour : null;
  const energyArrival = plannedAt !== null && dayEnergy.shown !== null ? { hour: plannedAt, energy: clampEnergy(dayEnergy.shown + dayDrain(nowHour) - dayDrain(plannedAt)) } : null;
  const energyCurve =
    dayEnergy.morning === null || dayEnergy.shown === null
      ? null
      : buildDayCurve({
          morning: dayEnergy.morning,
          nowHour: isToday ? nowHour : null,
          done: dayEnergy.items.filter((i) => i.done).map((i) => ({ name: i.name, hour: i.start, cost: i.cost })),
          adjust: dayEnergy.adjust,
          pending: plannedAt !== null && pendingSession ? { name: pendingSession.name, hour: plannedAt, cost: pendingSession.cost } : null,
        });

  /** «Pregúntale a Rex»: lo que cuenta de cada número del anillo (con el desglose real), y a dónde lleva cada botón de su globo. */
  const explanations = {
    preparacion: explainReadiness(shown.readiness),
    energia: explainEnergy({
      morning: dayEnergy.morning,
      done: dayEnergy.items.filter((i) => i.done).map((i) => ({ name: i.name, cost: i.cost, gain: i.gain })),
      energy: dayEnergy.energy,
      computed: dayEnergy.computed,
      pending: dayEnergy.pending,
      projected: dayEnergy.shownProjected,
      isToday,
      shown: dayEnergy.shown,
      drain: dayEnergy.drain,
      arrival: energyArrival,
      curve: energyCurve,
      strap: buildStrapBlock(strapDay, sessionWindow, isToday),
    }),
    carga: explainLoad(shown.acwr, shown.readiness.loadPenalty),
    realizado: explainDone({
      real: shown.strain.real,
      planned: dayStart.planned ?? shown.strain.planned?.strain ?? null,
      target: shown.strain.target,
      status: shown.strain.status,
      rpe: shown.entry?.rpe,
      minutes: shown.entry?.durationMin,
    }),
    esfuerzo: explainEffort({
      real: shown.strain.real,
      planned: dayStart.planned ?? shown.strain.planned?.strain ?? null,
      target: shown.strain.target,
      status: shown.strain.status,
    }),
    previsto: explainPlanned(shown.strain.planned, shown.strain.target, shown.strain.fit),
    objetivo: explainObjective(shown.strain.target),
  };
  /** Tocar un aro o un número: el panel de Rex se abre con la pregunta ya hecha («¿Por qué mi preparación es 72?») y la explicación con su desglose. */
  function askRing(id: ExplainId) {
    const explanation = explanations[id];
    if (!explanation) return;
    setRingAsk({
      id: Date.now(),
      question: ringQuestion(id, { readiness: shown.readiness.total, real: shown.strain.real, planned: shown.strain.planned?.strain ?? null }),
      answer: explanationToAnswer(explanation),
    });
  }

  /** El objetivo de «Trabajarlo» (en los chips «WOD» y «Movimientos»). */
  function createWorkGoal(goal: Goal) {
    athleteRepository.saveProfile({ ...athleteRepository.getProfile(), goals: [...athleteRepository.getProfile().goals, goal] });
    // Un objetivo nuevo cambia lo que sale en las sesiones: las ya preparadas se vuelven a generar.
    resetUpcomingSessions(todayIso);
    setProfile(athleteRepository.getProfile());
  }

  /** El objetivo «Subir PR» que propone Rex (en «Nivel» y en «Mis marcas»). */
  function createLiftGoal(movementId: string) {
    const next = addSubirPrGoal(athleteRepository.getProfile(), movementId, todayIso);
    athleteRepository.saveProfile(next);
    setProfile(next);
  }

  /** Guardar las marcas editadas (desde «Mis marcas»): una marca distinta cambia los pesos, así que las sesiones ya generadas se recalculan al abrirlas. */
  function saveMarks(patch: Pick<AthleteProfile, 'prs' | 'variantPrs'>) {
    athleteRepository.saveProfile({ ...athleteRepository.getProfile(), ...patch });
    resetUpcomingSessions(todayIso);
    setProfile(athleteRepository.getProfile());
  }

  /** «Pregúntale a Rex»: el reparto común de `rexAskRouter.ts`, con lo que el Dashboard hace por su cuenta (qué toca, cómo estás, abrir un módulo). */
  function askRex(text: string): AskAnswer | 'close' {
    return routeAsk(text, 'dashboard', {
      todayIso,
      onWeightLogged: () => setBodyweightLog(athleteRepository.getBodyweightLog()),
      onMarkSaved: () => setProfile(athleteRepository.getProfile()),
      onWeekChanged: () => setProfile(athleteRepository.getProfile()),
      openMarks: (key) => openMarks(key),
      missing: () => (nutrition ? { protein: Math.max(0, nutrition.protein.target - nutrition.protein.done), carbs: Math.max(0, nutrition.carbs.target - nutrition.carbs.done) } : null),
      local: {
        dia: (intent) => dayAnswer(intent.label, describeDayForAsk({ offset: intent.offset, todayIso, profile, history, todaySession, todayStrain, bias: strainLearned.bias })),
        estado: () => {
          const prep = explanations.preparacion;
          const effort = explanations.esfuerzo;
          const tone = prep.tone === 'good' || prep.tone === 'mid' || prep.tone === 'bad' || prep.tone === 'info' ? prep.tone : 'info';
          return { lead: prep.lead, tone, text: `${shown.readiness.total !== null ? `Preparación ${shown.readiness.total} %. ` : ''}${effort.text}`, actions: [{ label: 'Ver la preparación', target: 'preparacion' }] };
        },
        modulo: (intent) => {
          runRexTarget(intent.target);
          return 'close';
        },
      },
    });
  }

  const dayCard = buildSessionCard({ isToday, session: isToday ? todaySession : null, entry: isToday ? shown.entry : history.find((h) => h.date === dayIso), strain: shown.strain, profile, history, workLog: athleteRepository.getWorkLog(), dayIso, companionDone: dayCompanion });
  // Rex guía: en tres momentos del día sale de la esquina y señala la tarjeta que toca. Una sola indicación por visita.
  const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00`).getDay();
  const guideInput = {
    isToday,
    needCheckin,
    card: dayCard.kind,
    recovery: dayCard.recovery === true,
    started: localStorage.getItem('train-better:session-started') === todayIso || athleteRepository.getWorkLog().some((e) => e.date === todayIso),
    hour: new Date().getHours(),
    usualHour: usualTrainingHour(history.filter((h) => weekdayOf(h.date) === weekdayOf(todayIso))) ?? usualTrainingHour(history),
  };
  const guideId = guideHere && guideOptions(guideInput).includes(guideHere) ? guideHere : guideSpent ? null : pickGuide(guideInput, loadGuideSeen(localStorage, todayIso));
  const arriveGuide = (id: GuideId) => {
    saveGuideSeen(localStorage, todayIso, [...loadGuideSeen(localStorage, todayIso), id]);
    setGuideHere(id);
  };
  const leaveGuide = (id: GuideId) => {
    setGuideHere(null);
    setGuideSpent(true);
    setGuideLeft(id);
  };
  const followGuide = (id: GuideId) => {
    setGuideHere(null);
    setGuideSpent(true);
    if (id === 'checkin') onOpenMorning();
    else if (id === 'entrenar') onNavigateToPlanificacion();
    else setShowDone(true);
  };

  return (
    <div className="flex flex-col gap-4 pb-28">
      {/* Rex, abajo a la derecha y siempre a la vista: al tocarlo dice el estado del día y abre el lab con atajos y módulos. */}
      <RexCorner
        openWith={ringAsk}
        away={guideHere !== null && guideId === guideHere}
        nudge={guideLeft}
        screen="dashboard"
        tileContext={{
          session: todayStrain !== null ? 'done' : todaySession === null ? 'none' : todaySession.isRestDay ? 'rest' : athleteRepository.getWorkLog().some((e) => e.date === todayIso) ? 'in-progress' : 'pending',
          tired: advice.tone === 'mid' || advice.tone === 'bad',
          pain: (profile.painFlags ?? []).length > 0,
          weekReview: Boolean(weeklyReview),
        }}
        ask={askRex}
        hints={REX_HINTS.dashboard}
        suggestion={rexPick.current}
        waiting={rexPick.waiting}
        typedAlready={wasTyped(rexMemory, rexPick.current.id, todayIso)}
        dots={rexDots}
        onAction={runRexTarget}
        onDismiss={() => updateRexMemory((m) => dismissSuggestion(m, rexPick.current.id, todayIso))}
        onNext={() => setRexCursor((c) => c + 1)}
        onTyped={() => updateRexMemory((m) => withTyped(m, rexPick.current.id, todayIso))}
      />
      {showNutrition && (
        <NutritionModal
          history={history}
          deloadToday={Boolean(todaySession?.deloadReason)}
          bodyweightLog={bodyweightLog}
          progress={nutrition}
          dayLabel={dayLabel(dayIso, todayIso)}
          onOpenNutricion={() => {
            setShowNutrition(false);
            onNavigateToNutricion();
          }}
          onClose={() => setShowNutrition(false)}
          onOpenBodyweight={() => {
            setShowNutrition(false);
            openWeight();
          }}
        />
      )}
      {openWeekMove && (
        <Modal open onClose={() => setOpenWeekMove(null)} title={weekMoveTitle(openWeekMove)}>
          <WeekMoveCard
            proposal={openWeekMove}
            todayIso={todayIso}
            onApply={() => {
              applyWeekPlan(openWeekMove.weekPlan, 'mover un día por tu forma', { onWeekChanged: () => setProfile(athleteRepository.getProfile()) });
              markWeekMove(openWeekMove.weekKey, 'applied');
            }}
            onLater={() => markWeekMove(openWeekMove.weekKey, 'later')}
            onUndo={() => {
              undoWeekChange({ onWeekChanged: () => setProfile(athleteRepository.getProfile()) });
            }}
            onClose={() => setOpenWeekMove(null)}
          />
        </Modal>
      )}
      {weekWindow && (
        <Modal open onClose={() => setWeekWindow(null)} title="Mi semana">
          <MyWeek
            view={weekWindow.view}
            onView={(view) => setWeekWindow((cur) => (cur ? { ...cur, view } : cur))}
            profile={profile}
            history={history}
            todayIso={todayIso}
            todaySession={todaySession}
            onOpenDay={(iso) => {
              setWeekWindow(null);
              // Hoy: a la pestaña Sesión. Otro día: uno hecho se mira aquí; uno que falta o sin apuntar abre su ventana (la de la tira).
              if (iso === todayIso) return onNavigateToPlanificacion();
              if (iso < todayIso && history.some((h) => h.date === iso)) return setDayIso(iso);
              openDay(new Date(`${iso}T12:00:00`));
            }}
            review={
              weekWindow.review
                ? {
                    review: weekWindow.review,
                    onAccept: () => {
                      const suggestion = weekWindow.review?.suggestion;
                      if (!suggestion) return;
                      const next = applyMacroReview(athleteRepository.getProfile(), suggestion, todayIso);
                      athleteRepository.saveProfile(next);
                      setProfile(next);
                    },
                    onDismiss: () => {
                      const suggestion = weekWindow.review?.suggestion;
                      if (!suggestion) return;
                      const next = withMacroWeekReviewed(athleteRepository.getProfile(), suggestion.reviewKey);
                      athleteRepository.saveProfile(next);
                      setProfile(next);
                    },
                    onAdjustGoal: (goalId, patch) => {
                      const next = applyGoalAdjustment(athleteRepository.getProfile(), goalId, patch);
                      athleteRepository.saveProfile(next);
                      // La meta cambia la prioridad del levantamiento: las sesiones ya preparadas se vuelven a generar.
                      resetUpcomingSessions(todayIso);
                      setProfile(athleteRepository.getProfile());
                    },
                    onDone: () => {
                      if (!weekWindow.review) return;
                      const next = withWeekReviewed(athleteRepository.getProfile(), weekWindow.review.weekKey);
                      athleteRepository.saveProfile(next);
                      setProfile(next);
                    },
                    onOpenEmphasis: () => {
                      setWeekWindow(null);
                      openEmphasisReview();
                    },
                    onGoPlanificacion: () => {
                      setWeekWindow(null);
                      onNavigateToPlanificacion();
                    },
                    onClose: () => setWeekWindow(null),
                  }
                : null
            }
          />
        </Modal>
      )}

      {/* Selector de día y pestañas, al estilo Whoop: el día elegido manda sobre todo lo de debajo. */}
      <DayHeader
        dayIso={dayIso}
        macro={macroChip(profile.macrocycles, todayIso, todaySession?.competition?.daysToEvent ?? null)}
        onOpenMacro={() => onNavigateToObjetivos()}
        onOpenMore={() => setShowMore(true)}
      />
      {showMore && <MoreMenu onClose={() => setShowMore(false)} onHistory={() => setTrainingView('diario')} onMarks={() => openMarks()} onWeight={openWeight} />}
      {/* La semana a la vista: tocar un día lo mira aquí; los que faltan y los pasados sin apuntar abren su ventana. Si fallara, vuelve el selector de siempre. */}
      <PartGuard name="la semana" fallback={<DaySelector dayIso={dayIso} todayIso={todayIso} onChange={setDayIso} left={<ThemeToggle round />} />}>
        <WeekRibbon
          profile={profile}
          history={history}
          goals={profile.goals ?? []}
          todayIso={todayIso}
          dayIso={dayIso}
          onSelectDay={setDayIso}
          onOpenDay={openDay}
          onOpenYear={() => setShowYear(true)}
          left={<ThemeToggle round />}
        />
      </PartGuard>
      {showYear && (
        <PartGuard name="el calendario" fallback={null}>
          <YearCalendar profile={profile} history={history} workLog={athleteRepository.getWorkLog()} todayIso={todayIso} onClose={closeYear} />
        </PartGuard>
      )}
      {weekDay && (
        <WeekDayModal
          profile={profile}
          history={history}
          goals={profile.goals ?? []}
          date={weekDay}
          todayIso={todayIso}
          onClose={() => setWeekDay(null)}
          onLoggedDay={() => {
            setHistory(athleteRepository.getHistory());
            setProfile(athleteRepository.getProfile());
          }}
          onRestChange={() => setProfile(athleteRepository.getProfile())}
        />
      )}
      {daySheet && (
        <DaySheet
          dayIso={dayIso}
          todayIso={todayIso}
          profile={profile}
          history={history}
          goals={profile.goals ?? []}
          entry={history.find((h) => h.date === dayIso)}
          workouts={(profile.workouts ?? []).filter((w) => w.date === dayIso)}
          mobility={(profile.mobilityLog ?? []).filter((m) => m.date === dayIso)}
          restMarked={isRestMarked(profile.restDates, dayIso)}
          effort={shown.strain.real === null ? null : Math.round(shown.strain.real)}
          recovery={isToday && recoveryPending ? { skipped: recoverySkipped } : undefined}
          onClose={() => setDaySheet(false)}
          onChanged={() => {
            setHistory(athleteRepository.getHistory());
            setProfile(athleteRepository.getProfile());
          }}
          onStart={() => {
            setDaySheet(false);
            onNavigateToPlanificacion();
          }}
          onViewDone={() => {
            setDaySheet(false);
            setShowDone(true);
          }}
          onAddOther={() => {
            setDaySheet(false);
            setWorkoutSheet({ editing: null });
          }}
          onEditWorkout={(id) => {
            setDaySheet(false);
            setWorkoutSheet({ editing: (profile.workouts ?? []).find((w) => w.id === id) ?? null });
          }}
          onDeleteWorkout={deleteWorkout}
          onEditMobility={(id) => {
            setDaySheet(false);
            setWorkoutSheet({ editing: null, mobility: profile.mobilityLog?.find((m) => m.id === id) });
          }}
          onDeleteMobility={deleteMobility}
          onRest={(on) => {
            setRestFor(dayIso, on);
            setDaySheet(false);
          }}
          onSkipRecovery={recoveryPending ? () => {
            skipRecovery();
            setDaySheet(false);
          } : undefined}
          onRestoreRecovery={recoveryPending ? () => {
            writeSkippedSession(null);
            setSkippedDay(null);
            setDaySheet(false);
          } : undefined}
        />
      )}
      {/*
        El estado del día: el check-in (el primer gesto de la mañana: al contestar se fija el objetivo de esfuerzo y se
        rehace la sesión) y los dos anillos, esfuerzo y preparación. Tocar un número le pregunta a Rex de dónde sale.
      */}
      <div {...swipe} className="touch-pan-y" data-tour="aros">
      <DayRing
        strain={shown.strain}
        energy={dayEnergy}
        start={dayStart}
        notDone={describeSkipped(shown.entry?.skipped)}
        readiness={shown.readiness}
        acwr={shown.acwr}
        dayKey={dayIso}
        resting={resting}
        isToday={isToday}
        onAsk={askRing}
        hintPending={ringHintPending}
        onHintSeen={markRingHint}
      />
      </div>

      {/* Hoy en palabras: lo que dice el consejo del día (lee lo mismo que los aros); los números quedan al tocar un aro. */}
      {isToday && advice.lead && (
        <PartGuard name="la frase de hoy" fallback={null}>
          <DayVerdict lead={advice.lead} reason={advice.reason} />
        </PartGuard>
      )}

      {/* Tu día: la tarjeta de la sesión (las cifras que importan) y las demás filas. */}
      <DayRows
        isToday={isToday}
        guide={
          guideId ? (
            { id: guideId, pointing: guideHere === guideId, node: <RexGuide key={guideId} id={guideId} onArrive={() => arriveGuide(guideId)} onGo={() => followGuide(guideId)} onLeave={() => leaveGuide(guideId)} /> }
          ) : undefined
        }
        plannedInRing={!resting && shown.strain.real === null && shown.strain.planned !== null}
        session={isToday ? todaySession : null}
        card={dayCard}
        sessionEnergy={dayEnergy.items.find((i) => i.kind === 'sesion')}
        others={dayEnergy.items.filter((i) => i.kind !== 'sesion')}
        resting={resting}
        onRemoveRest={isToday ? toggleRest : undefined}
        suggestion={resting && !dayEnergy.items.some((i) => i.kind === 'movilidad') ? mobilitySuggestion() : undefined}
        onEditMobility={(id) => setWorkoutSheet({ editing: null, mobility: profile.mobilityLog?.find((m) => m.id === id) })}
        top={
          askNight ? (
            <NightCard energy={dayEnergy} onPick={saveNight} />
          ) : null
        }
        checkin={needCheckin ? <CheckinHero onOpen={onOpenMorning} strap={strapLink(profile)} /> : null}
        // Antes de entrenar, de dónde sales, debajo de la sesión.
        morning={showMorning && !showSleep ? <MorningCard readiness={readiness} /> : null}
        tomorrow={
          isToday ? (
            <PartGuard name="mañana" fallback={null}>
              <TomorrowRow profile={profile} history={history} goals={profile.goals ?? []} todayIso={todayIso} onOpen={setWeekDay} />
            </PartGuard>
          ) : null
        }
        onOpenDone={() => setShowDone(true)}
        onNavigateToPlanificacion={onNavigateToPlanificacion}
        onEditDay={() => setDaySheet(true)}
        onEditWorkout={(id) => setWorkoutSheet({ editing: (profile.workouts ?? []).find((w) => w.id === id) ?? null })}
        pulse={dayHeart(profile.wodHeartLog, dayIso).length > 0 ? { dayIso, records: dayHeart(profile.wodHeartLog, dayIso), labels: dayWodLabels(profile, history, dayIso, isToday ? todaySession : null), results: dayWodResults(history, dayIso) } : undefined}
        sleep={showSleep ? <SleepMini readiness={shown.readiness} source={dayCheck?.hrvSource === 'pulsera' ? 'pulsera' : 'check-in'} onOpen={() => setFormChip('sueno')} log={profile.readinessLog ?? []} dayIso={dayIso} /> : null}
        recovery={recoveryToday ? <RecoveryMini recovery={recoveryToday} profile={profile} todayIso={todayIso} onOpenScanner={() => setScanner('recuperacion')} /> : null}
        onSkipSession={recoveryPending ? skipRecovery : undefined}
        onRecoverSession={() => {
          if (!restoreSkipped(todayIso)) return;
          setProfile(athleteRepository.getProfile());
          onNavigateToPlanificacion();
        }}
        sessionSkipped={recoverySkipped}
        nutrition={
          nutrition ? (
            <NutritionMini
              nutrition={nutrition}
              onOpen={() => {
                // Un día pasado abre la Nutrición mirando ese día.
                if (!isToday) handoff.put('nutri-act', `dia:${dayIso}`);
                onNavigateToNutricion();
              }}
            />
          ) : null
        }
        // Los próximos tests, con el resultado del de ese día dentro, y el Escáner (con «Tu nivel» dentro), solo hoy.
        tests={(() => {
          const test = (isToday ? athleteRepository.getCachedSession(dayIso) : profile.sessionCache?.[dayIso])?.levelTest;
          return (
            <TestsMini
              profile={profile}
              history={history}
              todayIso={todayIso}
              showUpcoming={isToday}
              doneKey={test && history.some((h) => h.date === dayIso) ? test.key : undefined}
              result={test ? <TestResultCard profile={profile} history={history} testKey={test.key} date={dayIso} flat /> : undefined}
            />
          );
        })()}
        extra={
          <>
            {isToday ? <ScannerCard onOpen={setScanner} status={scannerStatus} /> : null}
          </>
        }
      />

      {formChip !== null && (
        <Modal open onClose={() => setFormChip(null)} title={isToday ? 'Cómo estás' : `Cómo estabas · ${dayLabel(dayIso, todayIso)}`}>
          <FormScreen chip={formChip} onChip={setFormChip}>
            {(chip) =>
              chip === 'preparacion' ? (
                <PreparationTab
                  readiness={shown.readiness}
                  series={readinessSeries}
                  dayIso={dayIso}
                  isToday={isToday}
                  log={hrvLogWith(profile.readinessLog, profile.hrvHistory) ?? []}
                  todayCheck={todayReadiness}
                  learning={readinessLearning}
                  onSelect={setDayIso}
                  onOpenMorning={() => {
                    setFormChip(null);
                    onOpenMorning();
                  }}
                  pain={getActivePainFlags(profile.painFlags, dayIso).map((f) => PAIN_AREA_LABEL[f.area])}
                />
              ) : chip === 'sueno' ? (
                <SleepTab
                  log={profile.readinessLog ?? []}
                  dayIso={dayIso}
                  todayIso={todayIso}
                  learning={readinessLearning}
                  onSelect={setDayIso}
                  onOpenMorning={() => {
                    setFormChip(null);
                    onOpenMorning();
                  }}
                />
              ) : (
                <LoadPanel
                  acwr={shown.acwr}
                  trend={shown.trend}
                  onHistory={() => {
                    setFormChip(null);
                    setTrainingView('diario');
                  }}
                  onConsistency={() => {
                    setFormChip(null);
                    setTrainingView('constancia');
                  }}
                >
                  <StrainDetail
                    view={shown.strain}
                    onAdjust={() => {
                      setFormChip(null);
                      onNavigateToPlanificacion();
                    }}
                    dayLabel={dayLabel(dayIso, todayIso)}
                    isToday={isToday}
                  />
                  <WeekTrendCard build={buildTrend} selectedIso={dayIso} todayIso={todayIso} competitionDays={isToday ? (todaySession?.competition?.daysToEvent ?? null) : null} onSelect={setDayIso} />
                </LoadPanel>
              )
            }
          </FormScreen>
        </Modal>
      )}
      {workoutSheet && (
        <Modal open onClose={() => setWorkoutSheet(null)} title={workoutSheet.editing ? 'Corregir actividad' : isToday ? 'Añadir actividad' : `Añadir actividad · ${dayLabel(dayIso, todayIso)}`}>
          <WorkoutSheet
            dateIso={dayIso}
            editing={workoutSheet.editing}
            mobility={workoutSheet.mobility}
            costOf={workoutCost}
            gainOf={mobilityGain}
            onSaveMobility={(m) => saveMobility(m, workoutSheet.mobility ? 'Movilidad corregida' : 'Movilidad añadida')}
            onDeleteMobility={deleteMobility}
            onSave={(w) => saveWorkout(w, workoutSheet.editing ? 'Actividad corregida' : 'Actividad añadida')}
            onDelete={deleteWorkout}
            onTime={isToday ? (name) => {
              setWorkoutSheet(null);
              handoff.put('clock-other', name);
              onNavigateToPlanificacion();
            } : undefined}
          />
        </Modal>
      )}
      {showMobility && (
        <Modal
          open
          onClose={() => {
            setShowMobility(false);
            setMobilityPreset(undefined);
          }}
          title="Recovery"
        >
          <Movilidad
            preset={mobilityPreset}
            profile={profile}
            todayIso={todayIso}
            session={todaySession}
            trainedToday={todayStrain !== null}
            onProfileChange={saveForTomorrow}
            onClose={() => {
              setShowMobility(false);
              setMobilityPreset(undefined);
            }}
          />
        </Modal>
      )}
      {showDayDetail && dayBalanceNow && (
        <Modal open onClose={() => setShowDayDetail(false)} title="Cómo ha ido el día">
          <BalanceBox balance={dayBalanceNow} target={shown.strain.target} isToday notDone={describeSkipped(shown.entry?.skipped)} />
        </Modal>
      )}
      {showDone && <ActivityScreen onClose={() => setShowDone(false)} {...activityScreen()} />}
      {trainingView && (
        <Modal open onClose={() => setTrainingView(null)} title="Historial">
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-white/[0.05] p-1" role="tablist" aria-label="Historial">
            {(['diario', 'constancia', 'volumen'] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={trainingView === v}
                onClick={() => setTrainingView(v)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${trainingView === v ? 'bg-white/10 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
              >
                {v === 'diario' ? 'Diario' : v === 'constancia' ? 'Constancia' : 'Volumen'}
              </button>
            ))}
          </div>
          {trainingView === 'diario' ? (
            <TrainingDiary
              history={history}
              workLog={athleteRepository.getWorkLog()}
              trainingDatesLog={profile.trainingDatesLog ?? []}
              companionLog={profile.companionLog ?? []}
              onDeleteEntry={(date) => {
                athleteRepository.deleteHistoryEntry(date);
                setHistory(athleteRepository.getHistory());
                setProfile(athleteRepository.getProfile());
              }}
            />
          ) : trainingView === 'constancia' ? (
            <ConsistencyDetail
              week={weekCount}
              monthDays={stats.diasEntrenados}
              year={yearConsistency}
              calendar={<TrainingHeatmap history={history} trainingDates={trainedDates} trainingDaysPerWeek={profile.trainingDaysPerWeek} macrocycles={profile.macrocycles} />}
            />
          ) : (
            <VolumeContent />
          )}
        </Modal>
      )}

      {scanner !== null && (
        <Modal open onClose={() => setScanner(null)} title="Escáner">
          <ScannerScreen
            view={scanner}
            onView={setScanner}
            onClose={() => setScanner(null)}
            headline={scannerStatus.headline?.text ?? null}
            profile={profile}
            history={history}
            todayIso={todayIso}
            onCreateWorkGoal={createWorkGoal}
            liftExtra={{
              balance: <LiftBalanceExtras imbalanceGroups={imbalanceGroups} />,
              response: <LiftResponseExtras profile={profile} history={history} todayIso={todayIso} bodyweightLog={bodyweightLog} />,
            }}
            level={
              <ScanLevelPanel
                profile={profile}
                history={history}
                todayIso={todayIso}
                card={levelCard}
                stats={stats}
                bodyweightLog={bodyweightLog}
                imbalanceGroups={imbalanceGroups}
                strengthRatio={strengthRatio}
                onSaveProfile={(patch) => {
                  athleteRepository.saveProfile({ ...athleteRepository.getProfile(), ...patch });
                  setProfile(athleteRepository.getProfile());
                }}
                onToggleTests={(enabled) => {
                  const current = athleteRepository.getProfile();
                  athleteRepository.saveProfile({ ...current, testPlan: { ...current.testPlan, enabled } });
                  dropTestDaySessions(todayIso);
                  setProfile(athleteRepository.getProfile());
                }}
                onSaveScaling={(date, scaling, scaled) => {
                  athleteRepository.updateHistoryScaling(date, scaling, scaled);
                  setHistory(athleteRepository.getHistory());
                  setProfile(athleteRepository.getProfile());
                }}
                onCreateGoal={createLiftGoal}
                onOpenObjetivos={() => {
                  setScanner(null);
                  onNavigateToObjetivos();
                }}
                onOpenProgramming={() => {
                  setScanner(null);
                  onNavigateToObjetivos('perfil');
                }}
                onOpenMarks={() => openMarks()}
                onOpenBody={openWeight}
              />
            }
          />
        </Modal>
      )}

      {levelWindow?.kind === 'marcas' && (
        <Modal open onClose={() => setLevelWindow(null)} title="Mis marcas">
          <PartGuard name="Mis marcas" fallback={<p className="text-sm text-neutral-400">Tus marcas no se han podido mostrar.</p>}>
            <MarksContent
              profile={profile}
              history={history}
              imbalanceGroups={imbalanceGroups}
              strengthRatio={strengthRatio}
              bodyweightKg={latestBodyweightKg}
              todayIso={todayIso}
              initialKey={levelWindow.mark}
              onSaveProfile={saveMarks}
              onCreateGoal={createLiftGoal}
              onOpenObjetivos={() => {
                setLevelWindow(null);
                setScanner(null);
                onNavigateToObjetivos();
              }}
            />
          </PartGuard>
        </Modal>
      )}

      {levelWindow?.kind === 'peso' && (
        <Modal open onClose={() => setLevelWindow(null)} title="Mi peso">
          <PartGuard name="Mi peso" fallback={<p className="text-sm text-neutral-400">Tu peso no se ha podido mostrar.</p>}>
            <BodyPanel
              profile={profile}
              bodyweightLog={bodyweightLog}
              onBodyweightChange={(log) => {
                setBodyweightLog(log);
                setProfile(athleteRepository.getProfile());
              }}
            />
          </PartGuard>
        </Modal>
      )}
    </div>
  );
}
