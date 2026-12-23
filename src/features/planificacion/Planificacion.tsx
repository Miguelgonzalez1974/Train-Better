import { useEffect, useMemo, useRef, useState } from 'react';
import { SessionActionBar } from './SessionActionBar';
import { sessionBus } from '../../lib/sessionBus';
import { CalendarClock, Timer, NotebookPen, Brain, Shuffle, Ghost as GhostIcon, HeartPulse, CalendarCheck2, Plus, Info, Trophy, Flame, SlidersHorizontal, Pencil, Frown, Plane, Dumbbell, PauseCircle, CalendarDays, Library, Bell, Undo2, FastForward } from 'lucide-react';
import type { OlyComplex } from '../../data/complexes';
import { ComplexLibrary } from './ComplexLibrary';
import { HardnessSheet, hardnessContextOf, type HardnessApplyInfo } from './HardnessControl';
import { DayStatusRow, PHASE_WORD } from './DayStatusRow';
import { hardnessAvailable, hardnessSituation, hardnessUnavailableReason, type HardnessLevel } from '../../engine/hardness';
import { learnHardness, suggestHardness } from '../../engine/hardnessLearning';
import type {
  AthleteProfile,
  DailySession,
  Goal,
  PainArea,
  RxOrScaled,
  SessionBlockResult,
  SessionHistoryEntry,
  SetFeedbackEntry,
  StrainTarget,
  WorkSetEntry,
  WodFeel,
  WodHeartRecord,
  WodResult,
  WodScalingEntry,
  WodScoreType,
  WodSplitsRecord,
} from '../../data/athlete/types';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { dropPendingCorrection, keepPendingCorrection } from '../../data/athlete/pendingCorrection';
import { restoreInterruptedCorrection } from '../shell/restoreInterruptedCorrection';
import type { DaySnapshot } from '../../data/athlete/localRepository';
import { toast } from '../../lib/toast';
import { confirmSheet } from '../../lib/confirmSheet';
import { buildWodDetail, buildWorkGoal } from '../../engine/wodMovements';
import { getMovementById } from '../../data/movements';
import {
  adoptAdditiveEngineFields,
  buildStrengthProgramWodAddition,
  generateOverrideSession,
  generateSessionForDate,
  previewMacroSession,
  hasActiveTrainingStructure,
  isCachedSessionOrphaned,
  isCachedSessionStale,
  peekRetestHeadsUp,
  resolveOlyPRKey,
  resolveStrengthPRKey,
  toHistoryEntry,
  wodMovementsOfSession,
  type SessionOverrideType,
} from '../../engine/generateSession';
import { getActiveMacrocycle, toLocalIsoDate } from '../../engine/periodization';
import { ensureWeekLocked } from './weeklyLock';
import { MESOCYCLE_PHASE } from '../../engine/oneRepMaxTables';
import {
  buildWodResult,
  EMPTY_WOD_FORM,
  formFromWodResult,
  getTestDayBlock,
  getWodParts,
  getWodScoreType,
  type WodResultForm,
} from '../../engine/wodScoring';
import type { Skips } from '../../engine/sessionParts';
import type { SkillOutcome } from '../../engine/skillFocus';
import { wodCapFor, type WodCap } from '../../engine/wodCap';
import { addPainFlags, clearPainArea, getActivePainFlags, PAIN_AREA_LABEL, prunePainFlags, type PainDuration } from '../../engine/painFlags';
import { describeRampStatus, suggestReturnRamp } from '../../engine/intensityRamp';
import { applyMacroReview, buildWeeklyMacroReview, withMacroWeekReviewed } from '../../engine/macroReview';
import { buildNextMacroSuggestion } from '../../engine/nextMacroSuggestion';
import { qualifiesForE1RMEstimate } from '../../engine/e1rm';
import { findTopWorkSet } from '../../engine/setFeedback';
import { blockDoneMap, DaySessionBlocks } from './DaySessionBlocks';
import { SessionSummaryCard } from './SessionSummaryCard';
import { SessionExtras } from './SessionExtras';
import { wodDoneInfos } from '../../engine/wodDone';
import { workDoneLines } from './workDoneLines';
import { buildSessionSummaryData } from '../../engine/sessionSummary';
import { appNav } from '../../lib/appNav';
import { invalidGroups, repairSession } from '../../engine/sessionRepair';
import { applyManualCorrection } from '../../engine/oneOffCorrections';
import { competitionCountdown, competitionHeadline } from '../shell/competitionMeta';
import { ensureStrainTarget } from '../../engine/strainTarget';
import { estimatePlannedStrain, planFit } from '../../engine/plannedStrain';
import { learnStrain } from '../../engine/strainLearning';

import {
  CoachNoticesBody,
  CoachReasonsList,
  summarizeNotices,
  type CoachNoticesProps,
} from './CoachNotices';
import { RexSupport } from './RexSupport';
import type { SupportAction, SupportEffect } from './rexSupportFlow';
import { RexCorner } from '../dashboard/RexCorner';
import { dismissSuggestion, dockStats, loadRexMemory, pickRexSuggestion, saveRexMemory, wasTyped, withTyped, type RexMemory, type RexTarget } from '../dashboard/rexDashboard';
import { buildPlanRexSuggestions } from './rexPlan';
import { CompanionCard, pickCompanionProgram } from './CompanionCard';
import { CompanionRecover } from './CompanionRecover';
import { ScreenRex } from '../dashboard/ScreenRex';
import { orderRefusal, routeAsk, undoWeekChange } from '../dashboard/rexAskRouter';
import { shortSessionLabel } from '../dashboard/rexMove';
import { planWeekChange, type WeekPlan } from '../../lib/weekShift';
import { dayLabel } from '../../lib/sessionMove';
import { withRestUnmarked } from '../../engine/restDays';
import { freeWodFrom, freeWodFromClock, freeWodResult, NO_FREE_WOD, withFreeWod, type FreeWod } from './freeWod';
import { OtherThingModal, type OtherFormState } from './OtherActivitySheets';
import { OTHER_KINDS, otherDaySession, otherKindInfo } from './otherActivity';
import { canLogSession, keepingOwnText, OWN_SESSION_LABEL } from './ownSession';
import { SessionDeck } from './PastDayDeck';
import { withAddedLifts } from '../../engine/addedLifts';
import { peekUndo } from '../../lib/weekUndo';
import { REX_HINTS } from '../dashboard/rexHints';
import { dayAnswer, type AskAnswer } from '../dashboard/rexAsk';
import { adaptDoneAnswer, adaptHowMuchAnswer, adaptProposalAnswer, adaptRefusalAnswer } from '../dashboard/rexAdapt';
import { planAdaptation, type AdaptRequest } from '../../lib/sessionAdapt';
import { describeDayForAsk } from '../dashboard/rexAskDay';
import { handoff } from '../../lib/handoff';
import { rexBus } from '../../lib/rexBus';
import type { LabSection } from '../dashboard/RexCorner';
import { generateCompanionSession } from '../../engine/generateSession';
import { acceptedCompanionLoad } from '../../engine/companionLoad';
import { clockTime } from '../../engine/energy';
import { acceptCompanion, companionStatus, declineCompanion, isCompanionTestSession, pauseCompanion, skipCompanion } from '../../engine/strengthCompanion';
import { feltLight, LIGHT_LABEL, levelTestDue, withTodayChoice } from '../../engine/dayLight';
import { getReadinessCheckForDate, getReadinessFactor } from '../../engine/readiness';
import type { WodScaleState } from './WodScaleBox';
import { buildComplexPool } from '../../engine/olyComplexes';
import { ReviewDeck } from './ReviewDeck';
import { wodLabelsOf } from './wodHeartLabels';
import { buildClosedEntry, liftRpeEntry, patchBlock, recordProgressionFor, withLoggedBlocks, type BlockLog } from './sessionClose';
import { TrainingTimer, type CardsConfig, type TrackConfig } from './TrainingTimer';
import { recordFromPlan } from '../../engine/wodClockPlan';
import { clockCardsFor } from './clockProps';
import { clockBus } from '../../lib/clockState';
import { otherClockMinutes, readOtherClock } from '../../lib/otherClock';
import { heartForClock } from '../../engine/heartEffort';
import { isSoftDay } from './clockProps';
import { wodKeyOf, buildSplitsRecord, pickGhost, summarizeGhost, wodTrackInfo, type Ghost, type GhostSummary } from '../../engine/wodGhost';
import { paceGhost, paceTip } from '../../engine/wodPace';
import { applyRepeatedWod, listRepeatableWods } from '../../engine/wodRepeat';
import { RepeatWodModal } from './RepeatWodModal';
import { readWod, type WodReading } from '../../engine/wodRead';
import { resetUpcomingSessions } from '../../lib/sessionCacheReset';
import { testNotice } from '../../engine/levelTestPlan';
import { TestDayCard, TestNotice, TestPostponed, TestResultCard } from './LevelTestCards';
import { postponeTest } from './testActions';
import { clockFormFor, clockSeenHint, isFormUntouched, pickClockStop, readClockRuns } from './workoutClockResult';
import { estimateBlockMinutes, estimateSessionMinutes } from '../../lib/sessionDuration';
import { timeLimitFor, weekdayPlural } from '../../engine/rexNotes';
import { Modal } from '../shell/Modal';


const PAIN_AREAS: PainArea[] = ['hombro', 'cadera-lumbar', 'rodilla', 'codo-muneca'];
const PAIN_DURATION_OPTIONS: { value: PainDuration; label: string }[] = [
  { value: 'dias', label: 'Unos días' },
  { value: 'semanas', label: '1-2 semanas' },
  { value: 'indefinido', label: 'Hasta quitarlo' },
];

/**
 * Un bloque admite feedback en caliente de la primera serie si es fuerza u oly con carga y con
 * series rectas de reps limpias — deja fuera los días de test 1RM (sin `sets`), las escaleras de
 * carga ("5-3-1"), el primer técnico de oly ("2-3") y los WOD de referencia. En esos casos no hay
 * "resto de series al mismo peso" que reajustar.
 */
function isAdjustableSetBlock(b: SessionBlockResult): boolean {
  if (b.block !== 'strength' && b.block !== 'oly') return false;
  if (b.movementId.startsWith('benchmark:')) return false;
  // Un complejo no calibra al coach: encadenar pesa menos que cada levantamiento y falsearía su 1RM estimado.
  if (b.complex) return false;
  // Los formatos de oly de serie única (single del día, EMOM) no llevan `sets` pero sí registran
  // el peso real y valoran esfuerzo — entran por `logAsSingle`.
  if ((b.sets === undefined || b.sets < 2) && !b.logAsSingle) return false;
  if (!b.loadKg || b.loadKg <= 0) return false;
  // El primer técnico del complejo de oly (reps "2-3") es preparación, no el esfuerzo principal.
  if (b.block === 'oly' && b.reps === '2-3') return false;
  // Cualquier otro levantamiento principal con carga lleva tarjeta — incluidos los días de rampa
  // "5-3-1" (reps no parseables): el ajuste por sensación no usa las reps y el registro de la serie
  // real pide sus propios números.
  return true;
}

/**
 * Resuelve la sesión de hoy desde la caché: sirve la cacheada si es válida; si quedó huérfana la
 * borra y regenera; si la generó una versión anterior del motor y aún no está registrada, la borra y
 * regenera; y si YA está registrada pero el sello es viejo, no la regenera —conserva lo que el
 * atleta hizo— pero le añade los campos nuevos aditivos del motor (ver `adoptAdditiveEngineFields`).
 * Sin macrociclo ni programa activo y nada elegido, devuelve `null`.
 */
function loadTodaySession(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  goals: Goal[],
  todayIso: string,
): DailySession | null {
  const session = loadTodaySessionBase(profile, history, goals, todayIso);
  if (!session || history.some((h) => h.date === todayIso)) return session;
  // Corrección puntual de la sesión del 17 nov (ver `engine/oneOffCorrections.ts`): se aplica una vez y deja el complejo en la librería.
  const fix = applyManualCorrection(session, athleteRepository.getProfile());
  if (!fix) return session;
  const current = athleteRepository.getProfile();
  if (!(current.customComplexes ?? []).some((c) => c.id === fix.newComplex.id)) {
    athleteRepository.saveProfile({ ...current, customComplexes: [...(current.customComplexes ?? []), fix.newComplex] });
  }
  athleteRepository.saveCachedSession(fix.session);
  return fix.session;
}

function loadTodaySessionBase(
  profile: AthleteProfile,
  history: SessionHistoryEntry[],
  goals: Goal[],
  todayIso: string,
): DailySession | null {
  const cached = athleteRepository.getCachedSession(todayIso);
  // El bloqueo semanal se resuelve ANTES de servir la cache: si la semana se re-planifico tras un dia
  // perdido, la sesion cacheada de hoy puede contradecir al bloqueo nuevo y hay que regenerarla.
  const structured = hasActiveTrainingStructure(profile, todayIso);
  const lockedProfile = structured ? ensureWeekLocked(profile, history, goals, todayIso) : profile;
  if (cached) {
    if (isCachedSessionOrphaned(cached, profile, todayIso)) {
      athleteRepository.deleteCachedSession(todayIso);
    } else if (!isCachedSessionStale(cached, lockedProfile.weeklyLocks?.[todayIso], history, lockedProfile.painFlags, lockedProfile.regenVariants?.[todayIso] ?? 0)) {
      // Una sesión de hoy aún sin registrar con bloques que el motor ya no programa (un press con mancuernas como fuerza principal, un
      // complejo que mezcla snatch y clean) se repara: una sesión que se registró y se deshizo queda «editada» y no se regeneraría sola.
      if (structured && invalidGroups(cached).length > 0 && !history.some((h) => h.date === todayIso)) {
        const fresh = generateSessionForDate(lockedProfile, history, new Date(), goals);
        const repaired = repairSession(cached, fresh);
        if (repaired !== cached) athleteRepository.saveCachedSession(repaired);
        return repaired;
      }
      return cached;
    } else if (history.some((h) => h.date === todayIso)) {
      const adopted = adoptAdditiveEngineFields(cached, profile, history, new Date(), goals);
      if (adopted !== cached) athleteRepository.saveCachedSession(adopted);
      return adopted;
    } else {
      athleteRepository.deleteCachedSession(todayIso);
    }
  }
  if (!structured) return null;
  const fresh = generateSessionForDate(lockedProfile, history, new Date(), goals);
  athleteRepository.saveCachedSession(fresh);
  return fresh;
}

interface PlanificacionProps {
  onNavigateToObjetivos: () => void;
}

export function Planificacion({ onNavigateToObjetivos }: PlanificacionProps) {
  const [profile, setProfile] = useState<AthleteProfile>(() => athleteRepository.getProfile());
  const [history, setHistory] = useState<SessionHistoryEntry[]>(() => athleteRepository.getHistory());
  const goals = profile.goals;
  const todayIso = toLocalIsoDate(new Date());
  const todayWeekdayLabel = (() => {
    const now = new Date();
    const s = now.toLocaleDateString('es-ES', { weekday: 'long' });
    const month = now.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
    return `${s.charAt(0).toUpperCase() + s.slice(1)} ${now.getDate()} ${month}`;
  })();
  const [session, setSession] = useState<DailySession | null>(() => loadTodaySession(profile, history, goals, todayIso));

  const [showCompletePanel, setShowCompletePanel] = useState(false);
  /** El atleta tocó Rx/escalado o la dureza en la tarjeta del WOD: al abrir el cierre no se reinician. */
  const wodDetailFromCards = useRef(false);
  /** «Hice otra cosa»: el registro rápido (solo esfuerzo y minutos) para un día en que no se hizo la sesión prevista. Lo ofrece Rex y está dentro del cierre. */
  function openQuickLog() {
    // Si acabas de parar el cronómetro, su tiempo ya sale puesto.
    const timed = readOtherClock(todayIso);
    setOtherHeart(heartForClock(athleteRepository.getProfile().wodHeartLog, timed));
    const timedKind = timed ? OTHER_KINDS.find((k) => k.label === timed.name)?.id : undefined;
    setOtherForm({
      kind: timedKind ?? (timed ? 'otro' : 'clase'),
      name: timed && !timedKind ? timed.name : '',
      wod: '',
      score: freeWodFromClock(readClockRuns(todayIso)),
      rpe: 7,
      minutes: otherClockMinutes(timed) ?? otherKindInfo('clase').minutes,
      moveTomorrow: true,
    });
    // ¿Se puede pasar la prevista a mañana? Solo si hoy es un día del plan (con estructura) y la semana lo admite.
    if (session && !session.isRestDay && session.source !== 'custom') {
      const wp = planWeekChange(athleteRepository.getProfile(), athleteRepository.getHistory(), { kind: 'desplazar', from: todayIso }, todayIso, shortSessionLabel);
      setOtherMove(typeof wp === 'object' ? wp : null);
    } else setOtherMove(null);
    setShowQuickLog(true);
  }
  /** «He acabado la sesión»: el mazo de tarjetas para anotar lo hecho al terminar (una por parte, con los pesos de cada serie y el cierre al final). */
  const [reviewMode, setReviewMode] = useState(false);
  /** Guarda las series que hay en pantalla en el mazo de anotar; se llama justo antes de registrar la sesión. */
  const reviewCommit = useRef<(() => SessionBlockResult[] | undefined) | null>(null);
  /** «Hice otra cosa» con ejercicios: la sesión que se está anotando en las tarjetas, aún sin guardar. */
  const [otherDraft, setOtherDraft] = useState<DailySession | null>(null);
  /** Si al guardar esas tarjetas la sesión prevista pasó a mañana. */
  const otherDraftMoved = useRef(false);
  /** Lo anotado en las tarjetas de los accesorios, el calentamiento y la vuelta a la calma (por posición del bloque): se escribe en la sesión del día al guardar. */
  const accessoryLogs = useRef<Record<number, BlockLog>>({});
  function openReview() {
    // En una sesión escrita por el atleta, el resultado del WOD arranca con lo del cronómetro (al corregir, con lo que ya estaba).
    if (!correctionRef.current) setOwnWod(freeWodFromClock(readClockRuns(todayIso)));
    setReviewMode(true);
    // El cierre (minutos, resultado del WOD…) arranca ya: con los minutos de una corrección si venían de ahí.
    setTestedLoadKg(testDayBlock?.loadKg ?? 0);
    setShowCompletePanel(true);
  }
  /** Una corrección en curso («Ver y corregir»): cómo estaba el día antes de quitar el registro, para devolverlo si se cancela. */
  const correctionRef = useRef<{ snapshot: DaySnapshot; sessionBefore: DailySession } | null>(null);
  /** Los minutos que ya estaban anotados en la sesión que se corrige: el cierre los enseña en vez de la estimación. */
  const correctionPrefill = useRef<{ durationMin: number } | null>(null);
  const [showComplexes, setShowComplexes] = useState(false);
  /** «Repetir un WOD que ya hice»: el selector abierto. */
  const [showRepeat, setShowRepeat] = useState(false);
  const [showHardness, setShowHardness] = useState(false);
  const [rxOrScaled, setRxOrScaled] = useState<RxOrScaled>('rx');
  // Qué se escaló del WOD (por movimiento) y cómo de duro fue: se anota en el cierre de la sesión.
  const [wodScaling, setWodScaling] = useState<WodScalingEntry[]>([]);
  const [wodFeel, setWodFeel] = useState<WodFeel | undefined>(undefined);
  const [rpe, setRpe] = useState(7);
  const [durationMin, setDurationMin] = useState(60);
  const [, setSpinning] = useState(false);
  const [editMode, setEditMode] = useState(false);

  // Resultado del WOD por parte: la 1 es el unico WOD de un dia normal (o la primera pieza de un dia de doble WOD).
  const [wodForms, setWodForms] = useState<Record<1 | 2, WodResultForm>>({ 1: EMPTY_WOD_FORM, 2: EMPTY_WOD_FORM });
  // "Qué has hecho" del cierre de sesión: las partes marcadas como no hechas (todo viene hecho). Se limpia al cerrar el panel.
  const [skips, setSkips] = useState<Skips>({});
  /** Cómo salió el skill del día (se pregunta en su tarjeta al cerrar). */
  const [skillOutcome, setSkillOutcome] = useState<SkillOutcome | null>(null);
  useEffect(() => {
    if (!showCompletePanel) {
      setSkips({});
      setSkillOutcome(null);
    }
  }, [showCompletePanel]);
  // Partes del WOD cuyo resultado salió prellenado desde el reloj de entreno (ver workoutClockResult).
  const [clockParts, setClockParts] = useState<(1 | 2)[]>([]);
  /** Partes del WOD cuyo cronómetro siguió más allá de su última parada (o no se paró): el cierre ofrece ese tiempo (ver `clockSeenHint`). */
  const [clockSeen, setClockSeen] = useState<Partial<Record<1 | 2, { seen: number; stoppedAt: number }>>>({});
  const [testedLoadKg, setTestedLoadKg] = useState(0);
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [customEditorMode, setCustomEditorMode] = useState<'replace' | 'append'>('replace');
  const [customTitleDraft, setCustomTitleDraft] = useState('');
  const [customNoteDraft, setCustomNoteDraft] = useState('');
  const [showTypePicker, setShowTypePicker] = useState(false);
  const [showAddWodPicker, setShowAddWodPicker] = useState(false);
  const [macroWodPreview, setMacroWodPreview] = useState<SessionBlockResult[] | null>(null);
  const [showPainPicker, setShowPainPicker] = useState(false);
  const [showRex, setShowRex] = useState(false);
  /** Por dónde empieza la conversación de Rex cuando RexLab ya sabe qué ha pasado (la molestia, «hoy no», faltar). */
  const [supportStart, setSupportStart] = useState<string | undefined>(undefined);
  const [showNotices, setShowNotices] = useState(false);
  // Rex en Planificación: el detalle del estado del día se abre con «Por qué»; lo apartado se recuerda en este dispositivo.
  const [showPlanDetail, setShowPlanDetail] = useState(false);
  const [rexMemory, setRexMemory] = useState<RexMemory>(() => loadRexMemory(typeof window !== 'undefined' ? window.localStorage : null));
  const [rexCursor, setRexCursor] = useState(0);
  const [regenNote, setRegenNote] = useState<string | null>(null);
  const [showReasons, setShowReasons] = useState(false);
  const [painAreaDraft, setPainAreaDraft] = useState<PainArea>('hombro');
  const [painDurationDraft, setPainDurationDraft] = useState<PainDuration>('semanas');
  const [showQuickLog, setShowQuickLog] = useState(false);
  /** El pulso de lo que se acaba de cronometrar como otra cosa (para sugerir el esfuerzo en «Hice otra cosa»). */
  const [otherHeart, setOtherHeart] = useState<WodHeartRecord | null>(null);
  /** «Anotar lo que hice»: la pregunta (¿la prevista o otra cosa?) y el registro corto de otra cosa. */
  const [otherForm, setOtherForm] = useState<OtherFormState>({ kind: 'clase', name: '', wod: '', score: NO_FREE_WOD, rpe: 7, minutes: 60, moveTomorrow: true });
  /** El resultado de un WOD escrito por el atleta, al cerrar una sesión suya. */
  const [ownWod, setOwnWod] = useState<FreeWod>(NO_FREE_WOD);
  /** Lo que cambiaría en la semana si la sesión prevista pasa a mañana (se calcula al abrir el registro, una vez). */
  const [otherMove, setOtherMove] = useState<WeekPlan | null>(null);

  const activePainFlags = useMemo(() => getActivePainFlags(profile.painFlags, todayIso), [profile.painFlags, todayIso]);
  const rampStatus = useMemo(() => describeRampStatus(profile.intensityRamp, new Date()), [profile.intensityRamp, todayIso]);
  const returnRampSuggestion = useMemo(
    () => suggestReturnRamp(profile.trainingDatesLog, profile.intensityRamp, todayIso),
    [profile.trainingDatesLog, profile.intensityRamp, todayIso],
  );
  const [returnRampDismissed, setReturnRampDismissed] = useState(false);
  const showReturnRampSuggestion = Boolean(returnRampSuggestion && !returnRampDismissed);

  const activeMacro = useMemo(() => getActiveMacrocycle(profile.macrocycles, todayIso), [profile.macrocycles, todayIso]);
  const macroReviewSuggestion = useMemo(
    () => buildWeeklyMacroReview(profile, history, activeMacro, new Date()),
    [profile, history, activeMacro],
  );
  const nextMacroSuggestion = useMemo(() => buildNextMacroSuggestion(profile, history), [profile, history]);
  const retestHeadsUp = useMemo(
    () => peekRetestHeadsUp(history, new Date(), profile.trainingDaysPerWeek),
    [history, profile.trainingDaysPerWeek],
  );

  const isMacroAvailable = Boolean(getActiveMacrocycle(profile.macrocycles, todayIso));
  const nextMacroStart = useMemo(() => {
    const upcoming = profile.macrocycles.filter((m) => m.startDate > todayIso).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (!upcoming) return null;
    return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(new Date(upcoming.startDate));
  }, [profile.macrocycles, todayIso]);
  const alreadyCompletedToday = useMemo(() => (session ? history.some((h) => h.date === session.date) : false), [history, session]);
  // Reconstruido desde el historial persistido (no desde estado efimero de la sesion) para que el
  // resumen post-sesion sobreviva a un refresco de pagina, igual que `alreadyCompletedToday`.
  const todayHistoryEntry = useMemo(() => history.find((h) => h.date === todayIso), [history, todayIso]);
  // Lo que se marcó como «No» al cerrar la sesión que se está viendo: no cuenta como hecho.
  const skippedParts = useMemo(() => (session ? history.find((h) => h.date === session.date)?.skipped : undefined), [history, session]);
  // Lo del resumen de la sesión hecha (progresión, PR, sugerencias de 1RM, racha), desde lo guardado: Rex lo cuenta en una frase.
  const summaryData = useMemo(
    () => (session && alreadyCompletedToday && todayHistoryEntry ? buildSessionSummaryData({ session, entry: todayHistoryEntry, profile, history, now: new Date() }) : null),
    [session, alreadyCompletedToday, todayHistoryEntry, profile, history],
  );
  // El resultado del WOD de hoy al pie de su tarjeta cuando la sesión ya está registrada.
  const wodDone = useMemo(
    () => (session && alreadyCompletedToday && todayHistoryEntry ? wodDoneInfos(session, todayHistoryEntry, history) : undefined),
    [session, alreadyCompletedToday, todayHistoryEntry, history],
  );
  const [setFeedbackLog, setSetFeedbackLog] = useState<SetFeedbackEntry[]>(() => athleteRepository.getSetFeedbackLog());
  const [workLog, setWorkLog] = useState<WorkSetEntry[]>(() => athleteRepository.getWorkLog());
  const todayWorkLog = useMemo(() => workLog.filter((e) => e.date === todayIso), [workLog, todayIso]);
  // La barra de abajo dice «Empezar» hasta que se pulsa (o hasta que hay series anotadas hoy) y entonces «He acabado la sesión».
  const [startedOn, setStartedOn] = useState<string | null>(() => {
    try {
      return localStorage.getItem('train-better:session-started');
    } catch {
      return null;
    }
  });
  const sessionStarted = (session ? startedOn === session.date : false) || todayWorkLog.length > 0;
  function startSession() {
    if (!session) return;
    try {
      localStorage.setItem('train-better:session-started', session.date);
    } catch {
      /* sin persistencia, la barra vuelve a decir «Empezar» al recargar */
    }
    setStartedOn(session.date);
    sessionBus.start();
  }
  // Lo hecho de verdad en fuerza y oly (series anotadas) bajo cada bloque, tanto con la sesión en marcha como ya cerrada.
  const workDone = useMemo(() => (session && !session.isRestDay ? workDoneLines(session, todayWorkLog) : undefined), [session, todayWorkLog]);
  /** Bundle para el popup de progresión del movimiento (tocar la carga de una serie de fuerza/oly). */
  const movementProgress = useMemo(
    () => ({ prs: profile.prs, variantPrs: profile.variantPrs, prLog: profile.prLog ?? [], workLog }),
    [profile.prs, profile.variantPrs, profile.prLog, workLog],
  );
  // La librería de complejos (fábrica + propios, favoritos y ocultos) y la semana del bloque de hoy (la 2 si hoy no cae en un bloque).
  const complexPool = useMemo(() => buildComplexPool(profile.customComplexes, profile.complexPrefs), [profile.customComplexes, profile.complexPrefs]);
  const complexWeek: 1 | 2 | 3 | 4 = session && session.mesocycleWeek >= 1 && session.mesocycleWeek <= 4 ? (session.mesocycleWeek as 1 | 2 | 3 | 4) : 2;
  const hasWodBlock = useMemo(() => Boolean(session?.blocks.some((b) => b.block === 'wod')), [session]);
  // Los WODs que ya hiciste y se pueden repetir (para correr contra tu marca); solo se calcula con el selector abierto.
  const repeatableWods = useMemo(() => (showRepeat ? listRepeatableWods(history, profile) : []), [showRepeat, history, profile]);
  // Objetivo de esfuerzo de hoy (el de la mañana, ver `engine/strainTarget.ts`): lo fija el Dashboard al contestar el
  // check-in; aquí se lee (y se fija si entras antes aquí) para comparar con la sesión prevista.
  const [strainTarget, setStrainTarget] = useState<StrainTarget | null>(() => profile.strainTargets?.[todayIso] ?? null);
  useEffect(() => {
    const fresh = athleteRepository.getProfile();
    const next = ensureStrainTarget(fresh, athleteRepository.getHistory(), todayIso);
    if (next !== fresh) {
      athleteRepository.saveProfile(next);
      setProfile((prev) => ({ ...prev, strainTargets: next.strainTargets }));
    }
    setStrainTarget(next.strainTargets?.[todayIso] ?? null);
  }, [todayIso]);
  const strainBias = useMemo(() => learnStrain(profile, history, todayIso).bias, [profile, history, todayIso]);
  // Lo que el coach ha aprendido de cómo aguantas la dureza que subes (ver engine/hardnessLearning.ts): corrige la previsión de un día subido.
  const hardnessLearn = useMemo(() => learnHardness(profile, history, todayIso), [profile, history, todayIso]);
  // La carga del programa de fuerza que convive con el macro cuenta en el esfuerzo (ver `engine/companionLoad.ts`): la tira de la semana lo enseña con ella
  // y la previsión de hoy suma la sesión del programa si ya has aceptado hacerla. Lo que aprende el coach sigue con el historial del macro solo.
  const companionExtra = useMemo(() => acceptedCompanionLoad(profile, todayIso, (p) => generateCompanionSession(profile, history, p, todayIso, { neutral: true })), [profile, history, todayIso]);
  const plannedStrain = useMemo(
    () => (session && !alreadyCompletedToday ? estimatePlannedStrain(session, history, strainBias + (session.hardness ? hardnessLearn.bias : 0), companionExtra) : null),
    [session, history, alreadyCompletedToday, strainBias, hardnessLearn.bias, companionExtra],
  );
  const planFitResult = plannedStrain && strainTarget ? planFit(plannedStrain, strainTarget) : null;
  // Se puede subir la dureza de hoy (ver `engine/hardness.ts`): una sesión normal de entreno todavía sin registrar.
  const canHarder = Boolean(session && !alreadyCompletedToday && hardnessAvailable(session));
  // El coach te sugiere subirla solo si ya sabe que la aguantas en esta situación (ver `suggestHardness`).
  const hardnessSuggestion = useMemo(
    () =>
      session && canHarder && !session.hardness && session.dayLight?.choice !== -1
        ? suggestHardness({
            learning: hardnessLearn,
            situation: hardnessSituation(hardnessContextOf(session)),
            light: hardnessContextOf(session).light,
            offered: true,
            planned: plannedStrain ? plannedStrain.strain : null,
            target: strainTarget,
            todayIso,
          })
        : null,
    [session, canHarder, hardnessLearn, plannedStrain, strainTarget, todayIso],
  );
  // Partes de WOD de hoy (1 en un dia normal, 2 en un dia de doble WOD) y como se puntua cada una.
  const wodParts = useMemo(() => (session ? getWodParts(session) : []), [session]);
  const wodMovements = useMemo(() => (session ? wodMovementsOfSession(session) : []), [session]);
  const wodScoreTypes = useMemo<Record<1 | 2, WodScoreType | null>>(
    () => ({ 1: session ? getWodScoreType(session, 1) : null, 2: session ? getWodScoreType(session, 2) : null }),
    [session],
  );
  // El límite de tiempo de cada parte del WOD (cap o duración del AMRAP), para el reloj de entreno.
  const wodCaps = useMemo<Record<1 | 2, WodCap | null>>(
    () => ({ 1: session ? wodCapFor(session, 1) : null, 2: session ? wodCapFor(session, 2) : null }),
    [session],
  );
  // La tira de tarjetas del reloj (tramos de cada parte, cuando el WOD se entiende) y el tope que le corresponde a cada una.
  const clock = useMemo(
    () => (session ? clockCardsFor(session, history, profile.wodGhosts ?? [], wodCaps) : { caps: { 1: null, 2: null }, cards: {} as Partial<Record<1 | 2, CardsConfig | null>> }),
    [session, history, profile.wodGhosts, wodCaps],
  );
  const clockCaps = clock.caps;
  const clockCards = clock.cards;
  // El modo fantasma del reloj: los tramos del WOD de cada parte (solo los WODs por tiempo) y el fantasma contra el que correr. Viene apagado
  // en un día suave (descarga, recuperación, semáforo ámbar o rojo): ahí el coach no empuja a correr contra nadie.
  const trackConfigs = useMemo<Partial<Record<1 | 2, TrackConfig | null>>>(() => {
    if (!session) return {};
    const soft = isSoftDay(session);
    const out: Partial<Record<1 | 2, TrackConfig | null>> = {};
    for (const part of wodParts) {
      const info = wodTrackInfo(session, part, wodScoreTypes[part], wodCaps[part]);
      out[part] = info
        ? {
            info,
            ghostFor: (mode) => pickGhost({ info, mode, todayIso: session.date, history, ghosts: profile.wodGhosts ?? [] }),
            ghostDefaultOff: soft,
            paceFor: () => paceTip({ info, todayIso: session.date, history, ghosts: profile.wodGhosts ?? [] }),
          }
        : null;
    }
    return out;
  }, [session, wodParts, wodScoreTypes, wodCaps, history, profile.wodGhosts]);
  /** Los parciales cronometrados hoy en cada parte del WOD (los del reloj de entreno), como se guardarían. Solo el día de hoy y las partes no saltadas. */
  function splitRecordsToday(): WodSplitsRecord[] {
    if (!session || session.date !== toLocalIsoDate(new Date())) return [];
    const runs = readClockRuns(session.date);
    const out: WodSplitsRecord[] = [];
    for (const part of wodParts) {
      const cfg = trackConfigs[part];
      const stop = pickClockStop(runs, part, wodParts.length);
      if (skips[part === 1 ? 'wod1' : 'wod2']) continue;
      const plan = clockCards[part]?.plan ?? null;
      const key = plan ? wodKeyOf(session, part) : null;
      if (stop?.events && plan && key) {
        const fromCards = recordFromPlan({ plan, events: stop.events, date: session.date, part, key, totalSeconds: stop.seconds, rx: rxOrScaled === 'rx', family: cfg?.info.family, basePlan: cfg?.info.plan, heart: stop.heart });
        if (fromCards) out.push(fromCards);
        continue;
      }
      if (!cfg || !stop?.marks) continue;
      const record = buildSplitsRecord({ date: session.date, info: cfg.info, mode: stop.trackMode ?? cfg.info.defaultMode, marks: stop.marks, totalSeconds: stop.seconds, rx: rxOrScaled === 'rx', capped: stop.capped, heart: stop.heart });
      if (record) out.push(record);
    }
    return out;
  }
  /** Contra qué corriste hoy: la pauta de Rex si la aceptaste en el reloj, o tu fantasma de siempre. */
  function ghostOfRecord(record: WodSplitsRecord): Ghost | null {
    // Con las tarjetas, la referencia son tus tiempos por movimiento de la vez anterior (si no corriste contra la pauta de Rex).
    const previous = record.moves && !record.amrap ? clockCards[record.part]?.previous : null;
    if (previous && !(session && pickClockStop(readClockRuns(session.date), record.part, wodParts.length)?.paceSeconds)) {
      return { kind: 'parciales', date: previous.date, durations: previous.seconds, totalSeconds: previous.totalSeconds, rx: null };
    }
    // Un WOD con descansos o por bloques no se compara con nada más.
    if (record.intervals) return null;
    const cfg = trackConfigs[record.part];
    if (!cfg || !session) return null;
    const stop = pickClockStop(readClockRuns(session.date), record.part, wodParts.length);
    return stop?.paceSeconds ? paceGhost(stop.paceSeconds, cfg.info, record.mode) : cfg.ghostFor(record.mode);
  }
  const ghostSummaries = useMemo<Partial<Record<1 | 2, GhostSummary>>>(
    () => {
      if (!showCompletePanel) return {};
      const out: Partial<Record<1 | 2, GhostSummary>> = {};
      for (const record of splitRecordsToday()) out[record.part] = summarizeGhost(record, ghostOfRecord(record));
      return out;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showCompletePanel, rxOrScaled, skips, trackConfigs],
  );
  // La lectura de Rex de cada parte (solo si hay algo que decir): dónde se hundió el ritmo y qué movimiento cede más.
  const wodReadings = useMemo<Partial<Record<1 | 2, WodReading>>>(
    () => {
      if (!showCompletePanel) return {};
      const out: Partial<Record<1 | 2, WodReading>> = {};
      for (const record of splitRecordsToday()) {
        const reading = readWod(record, ghostOfRecord(record));
        if (reading) out[record.part] = reading;
      }
      return out;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showCompletePanel, rxOrScaled, skips, trackConfigs],
  );
  /** «Trabajar» el movimiento flojo desde la lectura de Rex: un objetivo normal (se quita en Objetivos) y las sesiones por venir se vuelven a preparar. */
  function createWorkGoal(movementId: string): boolean {
    const goal = buildWorkGoal(movementId, todayIso);
    if (!goal) return false;
    const current = athleteRepository.getProfile();
    athleteRepository.saveProfile({ ...current, goals: [...current.goals, goal] });
    resetUpcomingSessions(todayIso);
    setProfile(athleteRepository.getProfile());
    return true;
  }
  const testDayBlock = useMemo(() => (session ? getTestDayBlock(session) : undefined), [session]);
  const testDayMovement = testDayBlock ? getMovementById(testDayBlock.movementId) : undefined;
  // Referencia para el cierre de sesión: lo que el coach calculó, a múltiplos de 5 y sin salirse de lo razonable.
  // Una sesión propia no tiene bloques que sumar: se propone una hora.
  const estimatedMin = useMemo(() => (session && session.source !== 'custom' ? Math.min(120, Math.max(20, Math.round(estimateSessionMinutes(session) / 5) * 5)) : 60), [session]);
  // Al abrir el cierre de sesión la duración arranca en la estimada: si fue lo normal, no hay que tocarla.
  useEffect(() => {
    if (!showCompletePanel) return;
    // Corrigiendo una sesión terminada, el cierre sale con lo que ya estaba anotado.
    const pre = correctionPrefill.current;
    correctionPrefill.current = null;
    setDurationMin(pre?.durationMin ?? estimatedMin);
    if (!wodDetailFromCards.current) {
      // Lo que ya anotaste en la tarjeta del WOD (entreno en tarjetas) llega al cierre tal cual; si no, arranca en Rx.
      setWodScaling([]);
      setWodFeel(undefined);
      setRxOrScaled('rx');
    }
    wodDetailFromCards.current = false;
    // Si paraste el reloj de entreno en el WOD, su tiempo o sus rondas llegan ya rellenos (editables). Solo se toca un
    // formulario que sigue vacío, y solo el día de hoy.
    if (!session || session.date !== toLocalIsoDate(new Date())) return;
    const runs = readClockRuns(session.date);
    const filled: (1 | 2)[] = [];
    const nextForms = { ...wodForms };
    const seenHints: Partial<Record<1 | 2, { seen: number; stoppedAt: number }>> = {};
    for (const part of wodParts) {
      const scoreType = wodScoreTypes[part];
      const stop = pickClockStop(runs, part, wodParts.length);
      const hint = clockSeenHint(stop, scoreType);
      if (hint) seenHints[part] = hint;
      const patch = scoreType && stop ? clockFormFor(stop, scoreType) : null;
      if (patch && isFormUntouched(wodForms[part])) {
        nextForms[part] = { ...wodForms[part], ...patch };
        filled.push(part);
      }
    }
    setClockSeen(seenHints);
    if (filled.length > 0) {
      setClockParts((prev) => [...new Set([...prev, ...filled])]);
      setWodForms(nextForms);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCompletePanel]);
  const resolveTestDayPRKey = testDayBlock?.block === 'oly' ? resolveOlyPRKey : resolveStrengthPRKey;

  /**
   * Bloques de fuerza/oly de hoy con una serie ya registrada en `workLog` (mazo de anotar) — solo esos
   * admiten el check-in de RPE: el peso y las reps salen de ahí, no se vuelven a pedir. Sin serie
   * registrada todavía no hay nada que calibrar.
   */
  const adjustableSetBlocks = useMemo(() => {
    if (!session || session.isRestDay || session.source === 'custom') return [];
    return session.blocks
      .map((block, index) => ({ block, index }))
      .filter(({ block }) => isAdjustableSetBlock(block))
      .flatMap(({ block, index }) => {
        const topSet = findTopWorkSet(todayWorkLog, block.movementId);
        if (!topSet) return [];
        const logEntry = setFeedbackLog.find((e) => e.date === session.date && e.movementId === block.movementId);
        return [
          {
            index,
            movementName: getMovementById(block.movementId)?.name ?? block.movementId,
            topSet,
            loggedRpe: logEntry?.actualRpe ?? null,
            estimated1rm: logEntry?.estimated1rm,
          },
        ];
      });
  }, [session, setFeedbackLog, todayWorkLog]);

  /** Misma percepción de esfuerzo, recortada para `SessionBlockCard`: ahí el check-in ya vive debajo
   * de su levantamiento, así que `index`/`movementName` no hacen falta. */
  const sessionCardFeedbackByIndex = useMemo(
    () =>
      new Map(
        adjustableSetBlocks.map((b) => [b.index, { topSet: b.topSet, loggedRpe: b.loggedRpe, estimated1rm: b.estimated1rm }]),
      ),
    [adjustableSetBlocks],
  );

  /**
   * Calibra el coach con el RPE de la serie más pesada que el atleta ya registró en `workLog` — el
   * peso y las reps de esa serie no se vuelven a pedir. Ya no reajusta las series que quedan hoy:
   * para eso el atleta ya tiene los +/- del mazo de anotar, más directos que una sugerencia derivada
   * de una sensación cualitativa.
   */
  function handleRateSet(index: number, rpe: number) {
    if (!session) return;
    const block = session.blocks[index];
    if (!block) return;
    const topSet = findTopWorkSet(todayWorkLog, block.movementId);
    if (!topSet) return;
    saveLiftRpe(block, topSet, rpe);
  }

  /** Guarda el esfuerzo de la serie más pesada de un levantamiento (con esa serie ya conocida): calibra al coach y estima el 1RM. */
  function saveLiftRpe(block: SessionBlockResult, topSet: { kg: number; reps: number }, rpe: number) {
    if (!session) return;
    // En una sesión escrita lo «previsto» es lo que se hizo: una valoración anterior no manda.
    const existing = session.source === 'custom' ? undefined : setFeedbackLog.find((e) => e.date === session.date && e.movementId === block.movementId);
    const entry = liftRpeEntry(session.date, block, topSet, rpe, existing, profile.prs, profile.variantPrs);
    if (!entry) return;
    athleteRepository.appendSetFeedbackEntry(entry);
    setSetFeedbackLog(athleteRepository.getSetFeedbackLog());
  }

  function generateAndCache(nextProfile: AthleteProfile): DailySession {
    const next = generateSessionForDate(nextProfile, history, new Date(), nextProfile.goals);
    athleteRepository.saveCachedSession(next);
    return next;
  }

  // `todayIso` se recalcula en cada render, pero `session` solo se cargaba una vez al montar — si
  // el atleta deja la pestaña abierta pasada la medianoche, esto resincroniza la sesion (y los
  // estados de "hoy" que dependen de ella) con el dia real la proxima vez que algo dispare un
  // render, en vez de quedarse mostrando el dia de ayer hasta recargar la pagina a mano.
  useEffect(() => {
    // Si el día cambia con una corrección abierta, las tarjetas se cierran: el registro de ayer vuelve a su sitio.
    if (correctionRef.current) {
      correctionRef.current = null;
      restoreInterruptedCorrection();
      setHistory(athleteRepository.getHistory());
      setWorkLog(athleteRepository.getWorkLog());
    }
    setSession(loadTodaySession(athleteRepository.getProfile(), athleteRepository.getHistory(), goals, todayIso));
    // `loadTodaySession` puede haber bloqueado la semana (`ensureWeekLocked`) escribiendo
    // directamente en el repositorio — se relee aqui para que el estado de React no se quede con un
    // `profile.weeklyLocks` desactualizado (un `handleSaveProfile` posterior partiria de este estado).
    setProfile(athleteRepository.getProfile());
    setShowCompletePanel(false);
    setReviewMode(false);
    setEditMode(false);
    setReturnRampDismissed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayIso]);

  function handleUpdateEntry(index: number, patch: Partial<SessionBlockResult>) {
    setSession((prev) => {
      if (!prev) return prev;
      const next = patchBlock(prev, index, patch);
      athleteRepository.saveCachedSession(next);
      return next;
    });
  }

  /** Añade un movimiento nuevo justo despues de `afterIndex` — solo en bloques que son listas simples (ver `blockHasFixedShape` en SessionBlockCard.tsx). */
  function handleAddEntry(newEntry: SessionBlockResult, afterIndex: number) {
    setSession((prev) => {
      if (!prev) return prev;
      const blocks = [...prev.blocks];
      blocks.splice(afterIndex + 1, 0, newEntry);
      const next: DailySession = { ...prev, blocks, editedByAthlete: true };
      athleteRepository.saveCachedSession(next);
      return next;
    });
  }

  function handleRemoveEntry(index: number) {
    setSession((prev) => {
      if (!prev) return prev;
      const next: DailySession = { ...prev, blocks: prev.blocks.filter((_, i) => i !== index), editedByAthlete: true };
      athleteRepository.saveCachedSession(next);
      return next;
    });
  }

  function handleSaveProfile(newProfile: AthleteProfile) {
    athleteRepository.saveProfile(newProfile);
    // Al cambiar las programaciones de las que sale el WOD (o cómo se elige por esfuerzo), las vistas previas de dias futuros ya cacheadas se descartan
    // para que se recalculen con las nuevas (hoy se recalcula justo debajo).
    if (JSON.stringify(newProfile.wodSources ?? null) !== JSON.stringify(profile.wodSources ?? null) || (newProfile.wodEffortMode ?? null) !== (profile.wodEffortMode ?? null)) {
      for (const date of Object.keys(athleteRepository.getProfile().sessionCache ?? {})) {
        if (date > todayIso) athleteRepository.deleteCachedSession(date);
      }
      newProfile = athleteRepository.getProfile();
    }
    setProfile(newProfile);
    // Solo se recalcula la sesion de hoy (p.ej. tras cambiar un PR) si ya habia una elegida —
    // guardar el perfil no debe materializar una sesion cuando se esta esperando a que el
    // atleta elija que hacer hoy (sin macrociclo activo).
    if (session) setSession(generateAndCache(newProfile));
  }

  /**
   * Guarda los complejos propios y los favoritos y ocultos de la librería. No regenera la sesión de hoy (podría estar a medias o
   * editada a mano): solo se descartan las vistas previas de los días siguientes para que se recalculen con la librería nueva.
   */
  function handleSaveComplexes(next: { customComplexes: OlyComplex[]; complexPrefs: { favorites: string[]; hidden: string[] } }) {
    const fresh = athleteRepository.getProfile();
    athleteRepository.saveProfile({ ...fresh, customComplexes: next.customComplexes, complexPrefs: next.complexPrefs });
    for (const date of Object.keys(athleteRepository.getProfile().sessionCache ?? {})) {
      if (date > todayIso) athleteRepository.deleteCachedSession(date);
    }
    setProfile(athleteRepository.getProfile());
  }

  /** Guarda la dureza pedida para hoy y rehace la sesión con ella (0 = volver a como la programó el coach). */
  function handleApplyHardness(level: HardnessLevel, info?: HardnessApplyInfo) {
    // Se apunta lo que se sabía al subirla (situación, previsión, objetivo): el coach lo compara después con lo que pasó.
    const rest = (profile.hardnessLog ?? []).filter((e) => e.date !== todayIso);
    const hardnessLog = level > 0 && info ? [...rest, { date: todayIso, level: level as 1 | 2, ...info }].slice(-120) : rest;
    handleSaveProfile({ ...profile, hardness: { ...(profile.hardness ?? {}), [todayIso]: level }, hardnessLog });
    setShowHardness(false);
  }

  function handleActivateReturnRamp() {
    if (!returnRampSuggestion) return;
    handleSaveProfile({ ...profile, intensityRamp: returnRampSuggestion.ramp });
    setReturnRampDismissed(true);
  }

  function handleConfirmMacroReview() {
    if (!macroReviewSuggestion) return;
    handleSaveProfile(applyMacroReview(profile, macroReviewSuggestion, todayIso));
  }

  function handleDismissMacroReview() {
    if (!macroReviewSuggestion) return;
    handleSaveProfile(withMacroWeekReviewed(profile, macroReviewSuggestion.reviewKey));
  }
  /**
   * "Regenerar sesión": da OTRO WOD (y el core/skill que dependan del azar) para hoy. La fuerza, el oly y el accesorio
   * los fija el bloqueo semanal y no cambian. Cada pulsación sube la variante del día (`profile.regenVariants`), que
   * entra en la semilla del WOD, así que PC y móvil ven el mismo. Si el WOD está fijado por la semana (día de test)
   * no hay otro que dar y se avisa en vez de guardar nada.
   */
  function handleRegenerate() {
    if (!session || alreadyCompletedToday) return;
    setSpinning(true);
    setTimeout(() => setSpinning(false), 500);
    const wodSignature = (s: DailySession) =>
      s.blocks.filter((b) => b.block === 'wod').map((b) => `${b.movementId}|${b.reps ?? ''}|${b.format ?? ''}|${b.wodPart ?? ''}`).join(';');
    const before = wodSignature(session);
    const current = profile.regenVariants?.[todayIso] ?? 0;
    const date = new Date();
    for (let k = 1; k <= 4; k++) {
      const merged = { ...(profile.regenVariants ?? {}), [todayIso]: current + k };
      const recent = Object.fromEntries(Object.keys(merged).sort().slice(-14).map((d) => [d, merged[d]]));
      const candidateProfile: AthleteProfile = { ...profile, regenVariants: recent };
      const candidate = generateSessionForDate(candidateProfile, history, date, candidateProfile.goals);
      if (wodSignature(candidate) === before) continue;
      athleteRepository.saveProfile(candidateProfile);
      setProfile(candidateProfile);
      athleteRepository.saveCachedSession(candidate);
      setSession(candidate);
      setRegenNote(null);
      toast.show('WOD cambiado');
      return;
    }
    setRegenNote('Hoy el WOD está fijado por la semana (día de test o de referencia), así que no hay otro que dar.');
    setTimeout(() => setRegenNote(null), 6000);
  }

  /** «Hoy no, aplazar» o «pasarlo a la semana siguiente»: se rehacen las sesiones afectadas. */
  function handlePostponeTest(date: string) {
    postponeTest(todayIso, date);
    const fresh = athleteRepository.getProfile();
    if (date === todayIso) setSession(loadTodaySession(fresh, history, goals, todayIso));
    setProfile(athleteRepository.getProfile());
    toast.show('Test aplazado a la semana siguiente');
  }
  const upcomingNotice = testNotice(profile, history, todayIso);
  // Lo que daría ese día con lo que se sabe hoy: si el test se va a aplazar, el aviso lo dice.
  const noticePostponed = useMemo(
    () => (upcomingNotice ? generateSessionForDate(profile, history, new Date(`${upcomingNotice.date}T12:00:00`), profile.goals).levelTestPostponed?.reason : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upcomingNotice?.date, profile, history],
  );

  function openCustomEditor(mode: 'replace' | 'append' = 'replace') {
    setCustomEditorMode(mode);
    setCustomTitleDraft(mode === 'replace' && session?.source === 'custom' ? (session.customTitle ?? '') : '');
    setCustomNoteDraft(mode === 'replace' && session?.source === 'custom' ? (session.customNote ?? '') : '');
    setShowCustomEditor(true);
  }

  function handleSaveCustomSession() {
    const note = customNoteDraft.trim();
    if (!note) return;

    if (customEditorMode === 'append' && session) {
      const wodEntry: SessionBlockResult = {
        block: 'wod',
        movementId: 'custom-wod-note',
        title: customTitleDraft.trim() || undefined,
        format: 'Tu WOD',
        notes: note,
      };
      const next: DailySession = { ...session, blocks: [...session.blocks, wodEntry], editedByAthlete: true };
      athleteRepository.saveCachedSession(next);
      setSession(next);
      setShowCustomEditor(false);
      setShowAddWodPicker(false);
      return;
    }

    const next: DailySession = {
      date: session?.date ?? todayIso,
      mesocycleWeek: 0,
      isRestDay: false,
      blocks: [],
      source: 'custom',
      customTitle: customTitleDraft.trim() || undefined,
      customNote: note,
      swapLabel: OWN_SESSION_LABEL,
    };
    athleteRepository.saveCachedSession(next);
    setSession(next);
    setShowCustomEditor(false);
  }

  function handlePickType(type: SessionOverrideType | 'macro') {
    const next = type === 'macro' ? generateSessionForDate(profile, history, new Date(), goals) : generateOverrideSession(profile, history, new Date(), type);
    athleteRepository.saveCachedSession(next);
    setSession(next);
    setShowTypePicker(false);
  }

  function openAddWodPicker() {
    const macro = getActiveMacrocycle(profile.macrocycles, todayIso);
    // Determinista (misma semilla que `generateSessionForDate`): lo que se ve en la vista previa es
    // exactamente lo que se añade al confirmar.
    setMacroWodPreview(
      macro ? previewMacroSession(profile, history, macro, new Date(), goals).blocks.filter((b) => b.block === 'wod') : null,
    );
    setShowAddWodPicker(true);
  }

  function handleAddWod(type: SessionOverrideType | 'macro') {
    if (!session) return;
    const wodBlocks =
      type === 'macro'
        ? (macroWodPreview ?? [])
        : buildStrengthProgramWodAddition(history, type, profile.painFlags, todayIso, profile.intensityRamp).blocks;
    if (wodBlocks.length === 0) return;
    const next: DailySession = {
      ...session,
      blocks: [...session.blocks, ...wodBlocks],
      wodTag: type === 'macro' ? 'de tu macrociclo' : undefined,
      editedByAthlete: true,
    };
    athleteRepository.saveCachedSession(next);
    setSession(next);
    setShowAddWodPicker(false);
  }

  function buildPartResult(part: 1 | 2): WodResult | undefined {
    if (skips[part === 1 ? 'wod1' : 'wod2']) return undefined; // un WOD no hecho no tiene resultado
    const scoreType = wodScoreTypes[part];
    return scoreType ? buildWodResult(scoreType, wodForms[part]) : undefined;
  }

  /** Lo anotado del WOD al cerrar: Rx (sin escalados) o lo que se escaló, y la dureza. Sin movimientos que preguntar o con el WOD sin hacer, nada. */
  function wodDetailFor(): ReturnType<typeof buildWodDetail> {
    const asked = wodMovements.filter((m) => !skips[m.part === 1 ? 'wod1' : 'wod2']);
    if (asked.length === 0) return undefined;
    return buildWodDetail(asked, rxOrScaled, wodScaling, wodFeel);
  }

  /** `added`: los ejercicios que se añadieron en las tarjetas a una sesión escrita por el atleta. */
  function handleConfirmComplete(added?: SessionBlockResult[]) {
    if (!session) return;
    let nextMessage: string | null = null;

    if (testDayBlock && testDayMovement && testedLoadKg > 0) {
      const prKey = resolveTestDayPRKey(testDayMovement);
      if (prKey && testedLoadKg > profile.prs[prKey]) {
        // Un test de verdad exige la misma evidencia que ya le pedimos a una simple estimacion de
        // e1RM en un dia normal (Rx + RPE alto) — si no, un intento escalado o a medio gas podria
        // sobreescribir el PR con menos garantia que una serie de trabajo cualquiera.
        if (qualifiesForE1RMEstimate(rxOrScaled, rpe)) {
          const nextProfile = { ...profile, prs: { ...profile.prs, [prKey]: testedLoadKg } };
          athleteRepository.saveProfile(nextProfile);
          setProfile(nextProfile);
          nextMessage = `Nuevo PR registrado: ${testDayMovement.name} a ${testedLoadKg} kg. A partir de hoy tus sesiones se calculan sobre esta marca.`;
        } else {
          nextMessage = `Anotado ${testedLoadKg} kg en ${testDayMovement.name}, pero no se ha actualizado tu PR — un test real solo cuenta si vas a Rx y con RPE alto (cerca del límite).`;
        }
      }
    }

    // La sesión con lo anotado en las tarjetas. El historial solo recoge lo que se hizo (lo mismo que cerrar un día pasado: ver `sessionClose.ts`).
    const logged: DailySession = added ? withAddedLifts(session, added) : { ...session, blocks: withLoggedBlocks(session.blocks, accessoryLogs.current) };
    const closed = buildClosedEntry({
        session: logged,
        prs: profile.prs,
        skips: added ? {} : skips,
        rxOrScaled,
        rpe,
        durationMin,
        wodResults: { 1: buildPartResult(1), 2: buildPartResult(2) },
        wodParts,
        testedLoadKg: testDayBlock && testedLoadKg > 0 && !skips[testDayBlock.block as 'strength' | 'oly'] ? testedLoadKg : undefined,
        wodDetail: wodDetailFor(),
        wodSplits: splitRecordsToday(),
        // La hora de cierre sitúa la sesión en «Tu energía»; al corregirla se conserva la original.
        closedAt: correctionRef.current ? correctionRef.current.snapshot.entry?.closedAt : clockTime(new Date()),
        skillOutcome: skillOutcome ?? undefined,
    });
    athleteRepository.appendHistoryEntry(added ? withFreeWod(closed, ownWod) : closed);
    recordProgressionFor(session, skips);
    // Marca la sesion como "esto paso de verdad" en el mismo instante de completarla — no basta con
    // que el historial/workLog ya esten protegidos: sin esto, otro dispositivo que sincronice antes
    // de enterarse del entreno de hoy podia seguir ganando el empate y pisar la tarjeta del plan
    // (ver bug real: WOD, accesorios de oly y hasta un ejercicio de fuerza distintos tras completar).
    const completed: DailySession = { ...logged, editedByAthlete: true };
    accessoryLogs.current = {};
    athleteRepository.saveCachedSession(completed);
    setSession(completed);
    setHistory(athleteRepository.getHistory());
    // appendHistoryEntry tambien actualiza trainingDatesLog en el perfil persistido — sin esto,
    // returnRampSuggestion (que lee profile.trainingDatesLog del estado) no veria la sesion de hoy
    // hasta el proximo guardado de perfil o recarga.
    setProfile(athleteRepository.getProfile());
    setShowCompletePanel(false);
    setReviewMode(false);
    correctionRef.current = null;
    dropPendingCorrection();
    toast.show('Sesión registrada');
    // Un test que no actualizó el PR no deja rastro en el registro de PRs: se dice aquí, antes de pasar al Dashboard.
    if (nextMessage && !nextMessage.startsWith('Nuevo PR')) toast.show(nextMessage, { tone: 'warn', ttlMs: 12000 });
    // El entreno acaba en el Dashboard: ahí están los aros con lo realizado frente a lo previsto y el resumen de la sesión.
    appNav.goTo('dashboard');
  }

  /**
   * «Ver y corregir»: abre las tarjetas con lo que ya estaba anotado (series, kilos, Rx/escalado, dureza, RPE, minutos y resultado del WOD) para tocar
   * solo lo que cambió. El registro se quita mientras se corrige (así se puede volver a guardar) pero las series se conservan; salir sin guardar, o el
   * aviso, lo devuelve tal como estaba.
   */
  function handleCorrectDay() {
    if (!session) return;
    const snapshot = athleteRepository.snapshotDay(session.date);
    const sessionBefore = session;
    // La copia queda en el dispositivo antes de quitar nada: si la app se cierra a medias, el día no se pierde (ver `pendingCorrection.ts`).
    keepPendingCorrection({ snapshot, session: sessionBefore });
    athleteRepository.deleteHistoryEntry(session.date);
    for (const e of snapshot.workLog) athleteRepository.saveWorkSet(e);
    const entry = snapshot.entry;
    if (entry) {
      // Todo lo anotado vuelve a su sitio ya: lo que se toque en las tarjetas parte de ahí y el cierre no lo reinicia.
      correctionPrefill.current = { durationMin: entry.durationMin };
      setRpe(entry.rpe);
      setRxOrScaled(entry.rxOrScaled);
      setSkillOutcome(entry.skillOutcome ?? null);
      setWodScaling(entry.wodScaling ?? []);
      setWodFeel(entry.wodFeel);
      wodDetailFromCards.current = true;
      setWodForms({ 1: formFromWodResult(entry.wodResult), 2: formFromWodResult(entry.wodResult2) });
      setOwnWod(entry.freeWod ? freeWodFrom(entry.wodResult) : NO_FREE_WOD);
    }
    if (!entry) setOwnWod(NO_FREE_WOD);
    correctionRef.current = { snapshot, sessionBefore };
    setHistory(athleteRepository.getHistory());
    setWorkLog(athleteRepository.getWorkLog());
    setTestedLoadKg(testDayBlock?.loadKg ?? 0);
    openReview();
    toast.show('Corrigiendo tu sesión: al guardar se vuelve a registrar', { action: { label: 'Dejarlo como estaba', run: () => cancelCorrection() }, ttlMs: 8000 });
  }

  /** Sale de una corrección sin guardar: el registro vuelve tal como estaba. */
  function cancelCorrection() {
    const c = correctionRef.current;
    correctionRef.current = null;
    if (!c) return;
    restoreRegistration(c.snapshot, c.sessionBefore);
    dropPendingCorrection();
  }

  /** Devuelve un registro que se acaba de quitar («Volver a registrar»): la entrada, las series, la progresión y la sesión tal como estaba. */
  function restoreRegistration(snapshot: DaySnapshot, sessionBefore: DailySession) {
    if (!athleteRepository.restoreDay(snapshot)) {
      toast.show('Ese día ya tiene otro registro: no se ha tocado', { tone: 'warn' });
      return;
    }
    athleteRepository.saveCachedSession(sessionBefore);
    setSession(sessionBefore);
    setHistory(athleteRepository.getHistory());
    setWorkLog(athleteRepository.getWorkLog());
    setProfile(athleteRepository.getProfile());
    setShowCompletePanel(false);
    setReviewMode(false);
    toast.show('Registro devuelto');
  }

  function handleUndoComplete() {
    if (!session) return;
    // Sin pregunta: es reversible con el aviso («Volver a registrar»).
    const snapshot = athleteRepository.snapshotDay(session.date);
    const sessionBefore = session;
    athleteRepository.deleteHistoryEntry(session.date);
    const nextHistory = athleteRepository.getHistory();
    setHistory(nextHistory);
    setWorkLog(athleteRepository.getWorkLog());
    // Sin el registro, la sesión vuelve a poder repararse (ver `loadTodaySession`) y se enseña ya con lo corregido.
    setSession(loadTodaySession(athleteRepository.getProfile(), nextHistory, goals, todayIso));
    setProfile(athleteRepository.getProfile());
    toast.show('Registro de hoy deshecho', { action: { label: 'Volver a registrar', run: () => restoreRegistration(snapshot, sessionBefore) } });
  }

  /**
   * Registro rápido de un día fuera de plan (p.ej. entreno de equipo el sábado): sin Rx/escalado ni
   * detalle de bloques, solo RPE + duración — lo justo para que ACWR, racha y volumen semanal vean
   * el día, sin fingir que se hizo lo prescrito. Sustituye la sesión de hoy por una nota genérica
   * (mismo mecanismo que "Tu sesión") y registra el historial con `movementIds` vacío.
   */
  function handleConfirmQuickLog() {
    if (!session) return;
    const moved = applyOtherMove(session.date);
    const next = otherSessionFromForm(session);
    athleteRepository.saveCachedSession(next);
    athleteRepository.appendHistoryEntry(withFreeWod(toHistoryEntry(next, 'rx', otherForm.rpe, otherForm.minutes), otherForm.score));
    finishOtherLog(next, moved);
  }

  /** Lo que se guarda en «otra cosa». Si había una sesión propia escrita, el texto no se tira (ver `ownSession.ts`). */
  function otherSessionFromForm(current: DailySession): DailySession {
    return keepingOwnText(otherDaySession(current.date, current.mesocycleWeek, { kind: otherForm.kind, name: otherForm.name, wod: otherForm.wod, scored: Boolean(freeWodResult(otherForm.score)) }), current);
  }

  /**
   * «Pasar la prevista a mañana»: cada sesión del plan baja un día hasta que un descanso lo absorbe (lo mismo que «desplaza la semana» de Rex).
   * Hoy se escribe después con lo que se hizo, y deja de ser un descanso elegido: se ha entrenado. Devuelve si se movió.
   */
  function applyOtherMove(dateIso: string): boolean {
    if (!otherForm.moveTomorrow || otherMove === null) return false;
    // Se calcula otra vez sobre el perfil de ahora: entre abrir la hoja y guardar puede haber cambiado.
    const plan = planWeekChange(athleteRepository.getProfile(), athleteRepository.getHistory(), { kind: 'desplazar', from: dateIso }, dateIso, shortSessionLabel);
    if (typeof plan !== 'object') return false;
    athleteRepository.saveProfile(plan.profile);
    for (const c of plan.changes) if (c.date !== dateIso) athleteRepository.saveCachedSession(c.after);
    athleteRepository.saveProfile(withRestUnmarked(athleteRepository.getProfile(), dateIso));
    return true;
  }

  /** El día ya está registrado como «otra cosa»: se relee todo y se cierra lo que hubiera abierto. */
  function finishOtherLog(next: DailySession, moved: boolean) {
    setSession(next);
    // Si venía de una corrección, queda terminada.
    correctionRef.current = null;
    dropPendingCorrection();
    // Una carrera o una bici duras cambian las piernas de mañana: las sesiones por venir se rehacen (salvo si la prevista pasó a mañana, que ya está colocada).
    if (!moved) resetUpcomingSessions(todayIso);
    setHistory(athleteRepository.getHistory());
    setWorkLog(athleteRepository.getWorkLog());
    setSetFeedbackLog(athleteRepository.getSetFeedbackLog());
    setProfile(athleteRepository.getProfile());
    setOtherDraft(null);
    setShowQuickLog(false);
    // Si se llegó desde el mazo de anotar, se cierra.
    setReviewMode(false);
    setShowCompletePanel(false);
    toast.show(moved ? 'Anotado. La sesión prevista pasa a mañana' : 'Anotado como otra cosa');
  }

  /** «Añadir ejercicios» desde la hoja de «otra cosa»: pasa a las tarjetas; nada se guarda hasta «Guardar sesión». */
  function startOtherWithLifts() {
    if (!session) return;
    setOtherDraft(otherSessionFromForm(session));
    setShowQuickLog(false);
    setReviewMode(false);
    setShowCompletePanel(false);
  }


  /**
   * Para anotar lo que se hizo hace falta la sesión prevista de hoy. Si no está (se anuló el registro y quedó una sesión propia, o ninguna) y el plan
   * tiene sesión hoy, se vuelve a generar. Con la sesión de hoy ya registrada, o sin plan, no se toca nada. Devuelve si hay una sesión que anotar.
   */
  function recoverPlannedSession(): boolean {
    if (alreadyCompletedToday || athleteRepository.getHistory().some((h) => h.date === todayIso)) return false;
    if (canLogSession(session)) return true;
    if (!hasActiveTrainingStructure(profile, todayIso)) return false;
    athleteRepository.deleteCachedSession(todayIso);
    const fresh = loadTodaySession(athleteRepository.getProfile(), athleteRepository.getHistory(), goals, todayIso);
    setSession(fresh);
    setProfile(athleteRepository.getProfile());
    return canLogSession(fresh);
  }

  async function handleDeleteTodaySession() {
    if (!session) return;
    const ok = await confirmSheet({ title: '¿Borrar la sesión de hoy?', body: 'Volverás a elegir qué hacer hoy.', confirmLabel: 'Borrar sesión', danger: true });
    if (!ok) return;
    athleteRepository.deleteCachedSession(session.date);
    toast.show('Sesión de hoy borrada');
    setSession(hasActiveTrainingStructure(profile, session.date) ? generateAndCache(profile) : null);
    setEditMode(false);
    setShowCompletePanel(false);
  }

  function handleSavePainFlag() {
    // Si la zona ya tenía un aviso, el nuevo lo sustituye: nunca dos de la misma.
    const { painFlags } = addPainFlags(prunePainFlags(profile.painFlags, todayIso), [{ area: painAreaDraft, duration: painDurationDraft }], todayIso, () => crypto.randomUUID());
    const nextProfile = { ...profile, painFlags };
    handleSaveProfile(nextProfile);
    setShowPainPicker(false);
  }

  /** Lo que decide Rex ante un imprevisto: un aviso de molestia (se recalcula la sesión), días de descanso, o cambiar la sesión de hoy. */
  function handleRexApply(effect: SupportEffect) {
    if (effect.regenerate) handleSaveProfile(effect.profile);
    else if (effect.profile !== profile) {
      // Solo marcas de descanso: no se toca la sesión de hoy (podría estar a medias o ya hecha).
      athleteRepository.saveProfile(effect.profile);
      setProfile(effect.profile);
    }
    if (effect.swap) handlePickType(effect.swap);
  }

  function handleRemovePainFlag(id: string) {
    // No se borra: se marca como retirado hoy. Deja de evitar sus patrones al instante, pero la
    // carga de esos patrones vuelve en rampa las siguientes semanas (getPainReintroPatterns). Los
    // avisos cuya ventana de reintroduccion ya paso se limpian aqui.
    const painFlags = clearPainArea(prunePainFlags(profile.painFlags, todayIso), id, todayIso);
    handleSaveProfile({ ...profile, painFlags });
  }

  // Los avisos del coach ya no ocupan una barra: un icono arriba (con punto solo si hay algo que decidir) abre la hoja.
  const noticeProps: CoachNoticesProps = {
    activePainFlags,
    onRemovePainFlag: handleRemovePainFlag,
    rampStatus,
    returnRampSuggestion,
    showReturnRampSuggestion,
    onActivateReturnRamp: handleActivateReturnRamp,
    onDismissReturnRamp: () => setReturnRampDismissed(true),
    macroReviewSuggestion,
    onConfirmMacroReview: handleConfirmMacroReview,
    onDismissMacroReview: handleDismissMacroReview,
    nextMacroSuggestion,
    onNavigateToObjetivos,
    retestHeadsUp,
  };
  const noticeSummary = summarizeNotices(noticeProps);

  // Rex: la frase del estado del día y el aviso de que el coach tiene algo que contar. La molestia ya va dentro de la frase.
  const noticesWithoutPain = Math.max(0, noticeSummary.count - activePainFlags.length);
  const planComp = session?.competition;
  // Con la sesión hecha, Rex cuenta lo que importa en una frase (cambios de carga, un PR, la racha) y el resumen entero se abre aparte.
  const kgText = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`;
  const completedInfo =
    alreadyCompletedToday && session && summaryData
      ? {
          changes: summaryData.progression.flatMap((v) => {
            const name = getMovementById(v.record.movementId)?.name ?? v.record.movementId;
            if (v.change === 'subio' && v.nextKg) return [`${name} sube a ${kgText(v.nextKg)} el próximo día.`];
            if (v.change === 'bajo' && v.nextKg) return [`${name} baja a ${kgText(v.nextKg)} el próximo día: te están costando las series.`];
            return [];
          }),
          prMessage: summaryData.prMessage,
          e1rmPending: summaryData.e1rmSuggestions.length,
          streak: summaryData.streak,
          weekDone: summaryData.weekCount.done,
          weekPlanned: summaryData.weekCount.planned,
        }
      : null;
  // El programa de fuerza que convive con el macro: si hoy toca ofrecerlo (o ya lo aceptaste), Rex lo anuncia y la tarjeta cuelga bajo la sesión.
  const companionProgram = pickCompanionProgram(profile, todayIso);
  const companionStat = companionProgram ? companionStatus(companionProgram, todayIso) : null;
  const companionPlan =
    companionProgram && (companionStat?.kind === 'oferta' || companionStat?.kind === 'aceptada') ? generateCompanionSession(profile, history, companionProgram, todayIso) : null;
  const companionForRex =
    companionPlan && companionStat
      ? {
          title: companionPlan.title,
          number: companionPlan.index + 1,
          total: companionPlan.total,
          accepted: companionStat.kind === 'aceptada',
          late: companionStat.kind === 'oferta' && companionStat.late,
          isTest: companionPlan.isTest,
        }
      : null;
  /** Aplica un cambio al perfil guardado y refresca la pantalla (la tarjeta del programa de fuerza lo usa). */
  function commitCompanion(change: (p: AthleteProfile) => AthleteProfile) {
    const next = change(athleteRepository.getProfile());
    athleteRepository.saveProfile(next);
    setProfile(next);
  }
  function openSupport(node?: string) {
    setSupportStart(node);
    setShowRex(true);
  }
  const companionLive = companionProgram && (companionStat?.kind === 'oferta' || companionStat?.kind === 'aceptada' || companionStat?.kind === 'aplazada');
  /** Lo que se hace con el programa de fuerza desde RexLab: hacerla hoy, aplazarla, saltarla o pausar el programa. */
  function programAsk(action: 'aplazar' | 'saltar' | 'pausar' | 'hacer', days: number | null): AskAnswer {
    if (!companionProgram || !companionLive) return { lead: 'Sin sesión del programa.', tone: 'info', text: 'Hoy no toca ninguna sesión de tu programa de fuerza.', actions: [] };
    const id = companionProgram.id;
    if (action === 'hacer') {
      commitCompanion((p) => acceptCompanion(p, id, todayIso));
      return { lead: 'Hecho.', tone: 'good', text: 'La sesión del programa va en tu día. Al terminarla, apúntala en su tarjeta.', actions: [{ label: 'Verla', target: 'plan-programa' }] };
    }
    if (action === 'aplazar') {
      commitCompanion((p) => declineCompanion(p, id, todayIso));
      return { lead: 'Aplazada.', tone: 'info', text: 'La sesión no se pierde: mañana te la vuelvo a ofrecer.', actions: [] };
    }
    if (action === 'saltar') {
      if (companionPlan && isCompanionTestSession(companionProgram, companionPlan.index)) return { lead: 'Esa no se salta.', tone: 'mid', text: 'Es una sesión de test: solo se puede aplazar.', actions: [] };
      commitCompanion((p) => skipCompanion(p, id, todayIso, companionPlan?.title));
      return { lead: 'Saltada.', tone: 'info', text: 'El programa avanza a la siguiente sin hacerla.', actions: [] };
    }
    commitCompanion((p) => pauseCompanion(p, id, todayIso, days ?? 7));
    return { lead: 'Programa en pausa.', tone: 'info', text: `No te ofreceré nada del programa durante ${days ?? 7} días.`, actions: [] };
  }
  /**
   * Cambiar la sesión de hoy hablando («tengo 30 minutos», «sin accesorio», «solo fuerza»): primero se enseña qué se quitaría y solo se aplica con el
   * «Sí». La sesión de antes se guarda en memoria para poder deshacer mientras no recargues.
   */
  /** Se han movido sesiones de la semana (o se ha deshecho): se relee el perfil y la sesión de hoy, que puede haber cambiado de día o de contenido. */
  function reloadWeek() {
    const fresh = athleteRepository.getProfile();
    setProfile(fresh);
    setSession(loadTodaySession(fresh, history, goals, todayIso));
  }
  const adaptUndoRef = useRef<DailySession | null>(null);
  // Para enseñar «Deshacer el cambio» en el lab mientras haya algo que deshacer (la referencia sola no repinta).
  const [canUndoAdapt, setCanUndoAdapt] = useState(false);
  // «Deshacer el último cambio» de la semana: se ve mientras Rex lo recuerde (24 h, en este móvil); se relee al abrir el lab y tras cada cambio.
  const canUndoWeek = peekUndo() !== null;
  function adaptAsk(request: AdaptRequest, confirmed: boolean): AskAnswer {
    if (!session) return adaptRefusalAnswer('sin-sesion');
    if (alreadyCompletedToday) return adaptRefusalAnswer('hecha');
    const plan = planAdaptation(session, request);
    if (typeof plan === 'string') return adaptRefusalAnswer(plan);
    if (plan.removed.length === 0) return adaptProposalAnswer(request, plan);
    if (!confirmed) return adaptProposalAnswer(request, plan);
    adaptUndoRef.current = session;
    setCanUndoAdapt(true);
    athleteRepository.saveCachedSession(plan.session);
    setSession(plan.session);
    return adaptDoneAnswer(plan);
  }
  function adaptUndo(): AskAnswer {
    const before = adaptUndoRef.current;
    // Sin sesión acortada que deshacer, «deshaz el cambio» deshace el último cambio de la semana (mover, intercambiar, desplazar).
    if (!before) return peekUndo() ? undoWeekChange({ onWeekChanged: reloadWeek }) : adaptRefusalAnswer('nada-que-deshacer');
    athleteRepository.saveCachedSession(before);
    setSession(before);
    adaptUndoRef.current = null;
    setCanUndoAdapt(false);
    return { lead: 'Deshecho.', tone: 'good', text: 'La sesión de hoy vuelve a como estaba.', actions: [] };
  }
  /** La caja de RexLab de Planificación: lo que se hace aquí lo hace esta pantalla; lo demás lo reparte el común (`rexAskRouter.ts`). */
  function askRex(text: string): AskAnswer | 'close' {
    return routeAsk(text, 'planificacion', {
      todayIso,
      // Una marca nueva cambia los pesos: se relee el perfil y se recalcula la sesión de hoy (como al guardarla desde el perfil).
      onMarkSaved: () => handleSaveProfile(athleteRepository.getProfile()),
      // Se han movido sesiones de la semana: se relee el perfil y la sesión de hoy (que puede haber cambiado de día o de contenido).
      onWeekChanged: reloadWeek,
      local: {
        dolor: () => {
          openSupport('p_zone');
          return 'close';
        },
        'no-plan': () => {
          openSupport('t_what');
          return 'close';
        },
        faltar: () => {
          openSupport('a_why');
          return 'close';
        },
        'otro-wod': () => {
          if (!hasWodBlock || alreadyCompletedToday) return { lead: 'Hoy no hay WOD que cambiar.', tone: 'info', text: 'No hay un WOD en la sesión de hoy o ya está hecha.', actions: [] };
          handleRexAct('otro-wod');
          return 'close';
        },
        // «Empieza la sesión»: no hay nada que empezar en la app (se entrena y se anota al acabar); Rex lo dice y ofrece anotar.
        empezar: () => orderRefusal('empezar', todayIso) ?? { lead: 'A entrenar.', tone: 'good', text: 'Entrena tranquilo, sin el móvil. Cuando acabes, dime «he terminado» o pulsa «He acabado la sesión» y lo anotamos con calma.', actions: [] },
        // «He terminado» / «cierra la sesión»: el mazo para anotar lo hecho.
        cerrar: () => {
          const refused = orderRefusal('cerrar', todayIso);
          if (refused) return refused;
          if (!recoverPlannedSession()) return { lead: 'Hoy no hay sesión prevista.', tone: 'info', text: 'Hoy toca descanso o no hay una sesión que anotar. Si entrenaste algo, dime «hice otra cosa».', actions: [] };
          openReview();
          return 'close';
        },
        // «Anota lo que hice» y «hice otra cosa»: el mazo para anotar y el registro corto, sin salir de aquí.
        anotar: () => {
          const refused = orderRefusal('anotar', todayIso);
          if (refused) return refused;
          if (!recoverPlannedSession()) {
            return { lead: 'Hoy no hay sesión prevista.', tone: 'info', text: 'Hoy toca descanso o no hay una sesión que anotar. Si entrenaste algo, dime «hice otra cosa».', actions: [] };
          }
          openReview();
          return 'close';
        },
        'otra-cosa': () => {
          const refused = orderRefusal('otra-cosa', todayIso);
          if (refused) return refused;
          openQuickLog();
          return 'close';
        },
        programa: (intent) => programAsk(intent.action, intent.days),
        adaptar: (intent) => adaptAsk(intent.request, intent.confirmed),
        'adaptar-ayuda': () => (!session || alreadyCompletedToday ? adaptRefusalAnswer(session ? 'hecha' : 'sin-sesion') : adaptHowMuchAnswer()),
        'adaptar-deshacer': () => adaptUndo(),
        dia: (intent) =>
          dayAnswer(
            intent.label,
            describeDayForAsk({ offset: intent.offset, todayIso, profile, history, todaySession: session && !alreadyCompletedToday ? session : null, todayStrain: null, bias: strainBias }),
          ),
      },
    });
  }
  /** Las opciones de RexLab de Planificación: lo que antes estaba en «¿Cambiar algo?», agrupado, y el programa de fuerza. */
  const canChangeToday = Boolean(session && !session.isRestDay && !alreadyCompletedToday);
  const rexLab: LabSection[] = [
    // «Cambiar día» está siempre: sirve para cualquier día de la semana, tenga sesión hoy o no (descanso, ya hecha…).
    {
      title: 'Tu semana',
      items: [
        { id: 'cambiar-dia', label: 'Cambiar día', hint: 'mover, intercambiar, desplazar', icon: CalendarClock, ask: 'cambiar dia' },
        ...(canUndoWeek ? [{ id: 'deshacer-semana', label: 'Deshacer el último cambio', icon: Undo2, ask: 'deshaz el cambio de la semana' }] : []),
      ],
    },
    ...(canChangeToday
      ? [
          {
            title: 'Cambiar la sesión de hoy',
            items: [
              ...(hasWodBlock ? [{ id: 'otro-wod', label: 'Otro WOD', icon: Shuffle, onClick: () => handleRexAct('otro-wod') }] : []),
              ...(hasWodBlock ? [{ id: 'wod-fantasma', label: 'Repetir WOD fantasma', hint: 'correr contra tu marca de entonces', icon: GhostIcon, onClick: () => setShowRepeat(true) }] : []),
              ...(canHarder ? [{ id: 'mas-dura', label: 'Más dura', hint: '+1 / +2', icon: Flame, onClick: () => handleRexAct('dureza') }] : []),
              { id: 'acortar', label: 'Acortar la sesión', hint: 'tengo poco tiempo', icon: Timer, ask: 'acortar la sesion' },
              ...(canUndoAdapt ? [{ id: 'deshacer-cambio', label: 'Deshacer el cambio', icon: Undo2, ask: 'deshaz el cambio' }] : []),
              { id: 'tipo', label: 'Cambiar el tipo', hint: 'recovery, WOD libre', icon: SlidersHorizontal, onClick: () => handleRexAct('tipo') },
              { id: 'editar', label: 'Editar sesión', icon: Pencil, onClick: () => handleRexAct('editar') },
            ],
          },
        ]
      : []),
    {
      title: 'Si algo ha pasado',
      items: [
        { id: 'me-duele', label: 'Me duele algo', icon: HeartPulse, onClick: () => openSupport('p_zone') },
        { id: 'crono-otra-cosa', label: 'Cronometrar otra cosa', hint: 'pulso y recuperación', icon: Timer, onClick: () => clockBus.open('other') },
        ...(session && !session.isRestDay && !alreadyCompletedToday ? [{ id: 'otra-cosa', label: 'Hice otra cosa', hint: 'clase, running, equipo…', icon: NotebookPen, onClick: () => openQuickLog() }] : []),
        ...(!alreadyCompletedToday ? [{ id: 'no-estoy', label: 'Hoy no estoy para el plan', icon: Frown, onClick: () => openSupport('t_what') }] : []),
        { id: 'faltar', label: 'Voy a faltar unos días', icon: Plane, onClick: () => openSupport('a_why') },
      ],
    },
    ...(companionProgram && companionLive
      ? [
          {
            title: 'Programa de fuerza',
            items: [
              ...(companionStat?.kind !== 'aceptada' ? [{ id: 'prog-hacer', label: 'Hacerla hoy', hint: companionPlan ? `sesión ${companionPlan.index + 1}` : undefined, icon: Dumbbell, onClick: () => programAsk('hacer', null) }] : []),
              ...(companionStat?.kind !== 'aplazada' ? [{ id: 'prog-aplazar', label: 'Aplazar la del programa', hint: 'pasa a mañana', icon: FastForward, onClick: () => programAsk('aplazar', null) }] : []),
              { id: 'prog-semanas', label: 'Ver semana a semana', icon: CalendarDays, onClick: () => rexBus.emit('companion-weeks') },
              { id: 'prog-pausar', label: 'Pausar 7 días', icon: PauseCircle, onClick: () => programAsk('pausar', 7) },
            ],
          },
        ]
      : []),
    {
      title: 'Más',
      items: [
        { id: 'complejos', label: 'Librería de complejos', icon: Library, onClick: () => handleRexAct('complejos') },
        ...(noticeSummary.count > 0 ? [{ id: 'avisos', label: 'Avisos del coach', hint: String(noticeSummary.count), icon: Bell, onClick: () => handleRexAct('avisos') }] : []),
        ...(alreadyCompletedToday ? [{ id: 'corregir', label: 'Ver y corregir', hint: 'con lo anotado', icon: Pencil, onClick: () => handleCorrectDay() }] : []),
        ...(alreadyCompletedToday ? [{ id: 'deshacer-registro', label: 'Deshacer el registro', icon: Undo2, onClick: () => handleRexAct('deshacer') }] : []),
      ],
    },
  ];

  // Si RexLab de otra pantalla dejó dicho qué abrir (la molestia, «hoy no», faltar, otro WOD), se abre al llegar.
  // «Continuar sesión» del Dashboard: se mira al montar (sin gastarlo) para que el modo desarrollo, que repite los efectos, no lo pierda.
  // «Cronometrarlo» desde «Añadir entreno» del Dashboard: abre el crono en «otra cosa» con ese nombre.
  useEffect(() => {
    const name = handoff.take('clock-other');
    if (name) clockBus.open('other', 'main', name);
  }, []);
  const dashboardAct = useRef<string | null>(handoff.peek('plan-act'));
  useEffect(() => {
    const node = handoff.take('support-start');
    const pending = ['cerrar', 'anotar', 'otra-cosa', 'corregir'].includes(dashboardAct.current ?? '') ? dashboardAct.current : null;
    const act = handoff.take('plan-act') ?? pending;
    const canOpen = canLogSession(session) && !alreadyCompletedToday;
    if (node) openSupport(node);
    // «He acabado la sesión» (o «anotar») desde el Dashboard o Rex: el mazo para anotar lo hecho.
    else if (act === 'cerrar' && canOpen) openReview();
    else if (act === 'anotar' && !alreadyCompletedToday) {
      if (recoverPlannedSession()) openReview();
      else openQuickLog();
    }
    else if (act === 'otra-cosa' && session && !alreadyCompletedToday) openQuickLog();
    // «Corregir la sesión» desde la pantalla del entreno. La corrección empieza una sola vez (repetirla perdería la copia de cómo estaba); si el
    // efecto se repite (modo desarrollo) solo se vuelven a abrir las tarjetas.
    else if (act === 'corregir' && alreadyCompletedToday) {
      if (correctionRef.current) openReview();
      else handleCorrectDay();
    }
    else if (act === 'otro-wod' && hasWodBlock && !alreadyCompletedToday) {
      const t = window.setTimeout(() => handleRexAct('otro-wod'), 400);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lo que le dijiste a Rex de tu tiempo en este día de la semana («los jueves solo tengo 45 minutos»).
  const todayWeekday = new Date(`${todayIso}T12:00:00`).getDay();
  const todayTimeNote = timeLimitFor(profile.rexNotes, todayWeekday);
  const rexList = buildPlanRexSuggestions({
    canStart: canLogSession(session) && !alreadyCompletedToday,
    editing: editMode && Boolean(session && !session.isRestDay),
    restDay: Boolean(session?.isRestDay && !session.competition?.eventDay),
    completed: completedInfo,
    hasTrainingSession: Boolean(session && !session.isRestDay && !editMode && !alreadyCompletedToday),
    light: session?.dayLight ? { color: feltLight(session.dayLight), name: LIGHT_LABEL[feltLight(session.dayLight)].name } : null,
    planned: plannedStrain ? plannedStrain.strain : null,
    fit: planFitResult ? { kind: planFitResult.fit, diff: planFitResult.diff } : null,
    target: strainTarget ? { low: strainTarget.low, high: strainTarget.high } : null,
    hardness: session?.hardness ?? 0,
    canHarder,
    competition: planComp && !planComp.eventDay && planComp.daysToEvent > 0 ? { daysToEvent: planComp.daysToEvent, phase: PHASE_WORD[planComp.phase] } : null,
    painLabels: activePainFlags.map((f) => PAIN_AREA_LABEL[f.area]),
    emphasis: session?.profileEmphasis?.summary ?? null,
    notices: { count: noticesWithoutPain, actionable: noticeSummary.actionable },
    program: companionForRex,
    timeNote: todayTimeNote && session?.source !== 'custom' ? { day: weekdayPlural(todayWeekday), minutes: todayTimeNote, sessionMinutes: estimatedMin } : null,
  });
  const rexPick = pickRexSuggestion(rexList, rexMemory, todayIso, rexCursor);
  const showRexBar = rexList.length > 0 && rexPick.current.id !== 'quiet';
  const showSessionBar = Boolean(session && !session.isRestDay && !editMode && !alreadyCompletedToday && canLogSession(session) && !reviewMode && !otherDraft);
  function updateRexMemory(change: (m: RexMemory) => RexMemory) {
    setRexMemory((prev) => {
      const next = change(prev);
      if (next !== prev) saveRexMemory(typeof window !== 'undefined' ? window.localStorage : null, next);
      return next;
    });
  }
  function runPlanTarget(target: RexTarget) {
    if (target === 'plan-detalle') setShowPlanDetail((v) => !v);
    else if (target === 'plan-motivos') setShowReasons(true);
    else if (target === 'plan-dureza') setShowHardness(true);
    else if (target === 'plan-molestia') setShowPainPicker(true);
    else if (target === 'plan-avisos') setShowNotices(true);
    else if (target === 'plan-resumen') {
      // El resumen de la sesión hecha está en el Dashboard: se va allí y se abre.
      handoff.put('dash-act', 'resumen');
      appNav.goTo('dashboard');
    }
    else if (target === 'plan-cambiar') setShowRex(true);
    else if (target === 'plan-anotar') {
      if (recoverPlannedSession()) openReview();
      else openQuickLog();
    }
    else if (target === 'plan-corregir') handleCorrectDay();
    else if (target === 'plan-terminar') setEditMode(false);
    else if (target === 'plan-programa') document.getElementById('companion-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  /** Los cambios directos de la sesión que Rex ofrece en «¿Cambiar algo?»: otro WOD, el selector de tipo o la hoja de dureza. */
  function handleRexAct(action: SupportAction) {
    if (action === 'otro-wod') handleRegenerate();
    else if (action === 'tipo') setShowTypePicker(true);
    else if (action === 'editar') setEditMode(true);
    else if (action === 'complejos') setShowComplexes(true);
    else if (action === 'avisos') setShowNotices(true);
    else if (action === 'deshacer') handleUndoComplete();
    else if (action === 'borrar') handleDeleteTodaySession();
    else setShowHardness(true);
  }

  /** Lo del WOD que se anota en las tarjetas (Rx o escalado por movimiento y dureza): el mismo estado que el cierre. Lo usan las tarjetas y el mazo de anotar. */
  const cardsWod: WodScaleState | undefined =
    wodMovements.length > 0
      ? {
          movements: wodMovements,
          rxOrScaled,
          onRxOrScaled: (v) => {
            wodDetailFromCards.current = true;
            setRxOrScaled(v);
          },
          scaling: wodScaling,
          onScaling: (next) => {
            wodDetailFromCards.current = true;
            setWodScaling(next);
            if (next.length > 0) setRxOrScaled('scaled');
          },
          feel: wodFeel,
          onFeel: (v) => {
            wodDetailFromCards.current = true;
            setWodFeel(v);
          },
        }
      : undefined;

  return (
    <div className="flex flex-col gap-4 pb-44">      <Modal open={showNotices} onClose={() => setShowNotices(false)} title="Avisos del coach">
        <CoachNoticesBody {...noticeProps} />
      </Modal>
      <Modal open={showReasons} onClose={() => setShowReasons(false)} title="Por qué tu sesión es así hoy">
        <CoachReasonsList reasons={session?.coachReasons ?? []} />
      </Modal>
      {session && <TrainingTimer caps={clockCaps} track={trackConfigs} cards={clockCards} heartLabels={wodLabelsOf(session.blocks)} noWod={session.isRestDay || !session.blocks.some((b) => b.block === 'wod')} />}
      {otherDraft && (
        <SessionDeck
          today
          dateIso={otherDraft.date}
          session={otherDraft}
          initial={{ rpe: otherForm.rpe, minutes: otherForm.minutes, score: otherForm.score }}
          openPicker
          beforeSave={() => {
            otherDraftMoved.current = applyOtherMove(otherDraft.date);
          }}
          onSaved={() => finishOtherLog(athleteRepository.getCachedSession(otherDraft.date) ?? otherDraft, otherDraftMoved.current)}
          onClose={() => {
            if (correctionRef.current) cancelCorrection();
            setOtherDraft(null);
          }}
        />
      )}
      {reviewMode && session && !session.isRestDay && !alreadyCompletedToday && (
        <ReviewDeck
          session={session}
          todayWorkLog={todayWorkLog}
          skips={skips}
          skillOutcome={skillOutcome}
          onSkillOutcome={setSkillOutcome}
          onSkip={(key, skipped) =>
            setSkips((prev) => {
              const next = { ...prev };
              if (skipped) next[key] = next[key] ?? {};
              else delete next[key];
              return next;
            })
          }
          commitRef={reviewCommit}
          freeWod={session.source === 'custom' ? { value: ownWod, onChange: setOwnWod } : undefined}
          swap={{ ctx: { prs: profile.prs, variantPrs: profile.variantPrs, painFlags: activePainFlags, todayIso: session.date }, complexPool, complexWeek, prs: profile.prs, variantPrs: profile.variantPrs, onSwap: handleUpdateEntry }}
          rpeToday={Object.fromEntries(setFeedbackLog.filter((e) => e.date === session.date && e.actualRpe !== undefined).map((e) => [e.movementId, e.actualRpe as number]))}
          onRateLift={saveLiftRpe}
          marks={{ prs: profile.prs, variantPrs: profile.variantPrs }}
          onLogBlock={(index, logged) => {
            accessoryLogs.current[index] = logged;
          }}
          scoreTypes={wodScoreTypes}
          forms={wodForms}
          onFormChange={(part, patch) => setWodForms((prev) => ({ ...prev, [part]: { ...prev[part], ...patch } }))}
          clockParts={clockParts}
          clockSeen={clockSeen}
          capSeconds={{ 1: wodCaps[1]?.kind === 'cap' ? wodCaps[1].seconds : undefined, 2: wodCaps[2]?.kind === 'cap' ? wodCaps[2].seconds : undefined }}
          targets={Object.fromEntries(wodParts.map((part) => [part, session.blocks.find((b) => b.block === 'wod' && (b.wodPart ?? 1) === part && b.wodTarget)?.wodTarget?.display]))}
          wod={cardsWod}
          ghostSummaries={ghostSummaries}
          wodReadings={wodReadings}
          onWorkMovement={createWorkGoal}
          rpe={rpe}
          onRpe={setRpe}
          durationMin={durationMin}
          onDuration={setDurationMin}
          test={testDayBlock && testDayMovement ? { movementName: testDayMovement.name, loadKg: testedLoadKg, onChange: setTestedLoadKg } : undefined}
          // Se guardan las series de la pantalla justo antes de registrar la sesión (el registro y la progresión las leen del almacén).
          onSave={() => {
            const added = reviewCommit.current?.();
            setWorkLog(athleteRepository.getWorkLog());
            if (added) setSetFeedbackLog(athleteRepository.getSetFeedbackLog());
            handleConfirmComplete(added);
          }}
          // Salir de una corrección sin guardar devuelve el registro tal como estaba.
          onExit={() => {
            if (correctionRef.current) cancelCorrection();
            setReviewMode(false);
            setShowCompletePanel(false);
          }}
          onOtherThing={openQuickLog}
        />
      )}      {showComplexes && (
        <ComplexLibrary profile={profile} workLog={workLog} week={complexWeek} onSave={handleSaveComplexes} onClose={() => setShowComplexes(false)} />
      )}

      {/* Solo la sesión de hoy y lo suyo: la semana vive en el Dashboard y la temporada en Objetivos. */}
      <div className="flex flex-col gap-4">
        <div className="contents">

      {!session && (
        <div className="card flex flex-col items-center gap-3 p-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-border bg-brand-surfaceMuted">
            <Brain size={24} strokeWidth={2} className="text-brand-neon" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Todavía no hay macrociclo activo</p>
            <p className="mt-1 text-xs text-neutral-400">
              {nextMacroStart ? `Hasta que empiece el ${nextMacroStart}, decides tú qué haces cada día.` : 'Decides tú qué haces cada día.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={() => handlePickType('random')}
              className="flex items-center gap-1.5 rounded-full border border-brand-border bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
            >
              <Shuffle size={13} strokeWidth={2.25} className="text-brand-gold" />
              Aleatoria
            </button>
            <button
              onClick={() => openCustomEditor()}
              className="flex items-center gap-1.5 rounded-full border border-brand-border bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
            >
              <NotebookPen size={13} strokeWidth={2.25} className="text-brand-gold" />
              Propia
            </button>
            <button
              onClick={() => handlePickType('recovery')}
              className="flex items-center gap-1.5 rounded-full border border-brand-border bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
            >
              <HeartPulse size={13} strokeWidth={2.25} className="text-brand-gold" />
              Recuperación
            </button>
          </div>
        </div>
      )}

      {/* Sin sesión, Rex sigue en su esquina de siempre con una frase sobre por qué. */}
      {!session && (
        <ScreenRex
          id="plan-sin-sesion"
          screen="planificacion"
          tileContext={{ session: 'none' }}
          lead="Sin sesión hoy."
          text={nextMacroStart ? `Tu macro empieza el ${nextMacroStart}. Hasta entonces decides tú qué haces cada día.` : 'Decides tú qué haces cada día.'}
        />
      )}

      {/* Sin macro activo hoy (p. ej. empieza mañana) el programa de fuerza también se ve: aún no ha empezado o se ofrece solo. */}
      {!session && <CompanionRecover profile={profile} todayIso={todayIso} commit={commitCompanion} />}
      {!session && <CompanionCard profile={profile} history={history} todayIso={todayIso} commit={commitCompanion} light={null} />}
      {!session && <SessionExtras profile={profile} history={history} session={null} todayIso={todayIso} closed={history.some((h) => h.date === todayIso)} onProfile={setProfile} onTime={(name) => clockBus.open('other', 'main', name)} />}

      {session && (
      <>
      <div className="flex flex-col gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              {session.competition?.eventDay ? 'Día de competición' : session.isRestDay ? 'Día de descanso' : todayWeekdayLabel}
            </h1>
            {/* El «por qué» de la sesión vive en las casillas de esfuerzo y semáforo; este botón solo queda donde no hay casillas. */}
            {(session.coachReasons?.length ?? 0) > 0 && !(!session.isRestDay && !editMode && (plannedStrain || session.dayLight)) && (
              <button
                onClick={() => setShowReasons(true)}
                title="Por qué tu sesión es así hoy"
                aria-label="Por qué tu sesión es así hoy"
                className="mt-1 flex h-6 w-6 items-center justify-center rounded-full text-neutral-600 transition-colors duration-200 hover:bg-white/5 hover:text-neutral-300"
              >
                <Info size={15} strokeWidth={2.25} />
              </button>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-400">
            {session.competition && (
              <>
                <span className="inline-flex items-center gap-1 font-semibold text-brand-gold">
                  <Trophy size={13} strokeWidth={2.5} />
                  {competitionHeadline(session.competition)}
                </span>
                {session.mesocycleWeek > 0 && !session.competition.eventDay && <span aria-hidden>·</span>}
              </>
            )}
            {session.mesocycleWeek > 0 && !session.competition?.eventDay && (
              <span>
                {MESOCYCLE_PHASE[session.mesocycleWeek as 1 | 2 | 3 | 4]}
                {session.phaseWeekInPhase && session.phaseLengthWeeks && session.phaseLengthWeeks > 1 &&
                  ` · sem. ${session.phaseWeekInPhase}/${session.phaseLengthWeeks}`}
              </span>
            )}
            {session.mesocycleWeek === 0 && !session.isRestDay && (
              <span>{session.strengthProgramLabel?.split(' · Semana ')[0] ?? session.swapLabel ?? 'Mantenimiento'}</span>
            )}
            {!session.isRestDay && session.dayEmphasis && (
              <>
                {session.mesocycleWeek > 0 && <span aria-hidden>·</span>}
                <span className={session.dayEmphasis === 'fuerza' ? 'text-brand-gold' : 'text-brand-orange'}>
                  {session.dayEmphasis === 'fuerza' ? 'Día de fuerza' : 'Foco metcon'}
                </span>
              </>
            )}
            {!session.isRestDay && !session.competition?.eventDay && session.source !== 'custom' && session.blocks.length > 0 && (
              <>
                <span aria-hidden>·</span>
                <span data-testid="session-size">
                  {new Set(session.blocks.map((b) => b.block)).size} bloques · ~{Math.max(5, Math.round(estimateSessionMinutes(session) / 5) * 5)} min
                </span>
              </>
            )}
          </div>
        </div>
        {/* Rex, en la esquina, cuenta el estado del día en una frase (semáforo, esfuerzo previsto, dureza, competición, molestias, perfil) y
            avisa de lo que el coach tiene para ti; sus botones (He acabado la sesión, Por qué, ¿Cambiar algo?) salen en el globo y en su panel.
            Las casillas con todo el detalle quedan detrás de «Por qué». */}
        {showRexBar && !reviewMode && !otherDraft && (
          <RexCorner
            raised={showSessionBar}
            speak
            screen="planificacion"
            tileContext={{
              session: session.isRestDay ? 'rest' : alreadyCompletedToday ? 'done' : todayWorkLog.length > 0 ? 'in-progress' : 'pending',
              tired: session.dayLight ? feltLight(session.dayLight) !== 'verde' : false,
              pain: activePainFlags.length > 0,
            }}
            dock={{ stats: dockStats({ low: strainTarget?.low ?? null, high: strainTarget?.high ?? null, real: null, planned: plannedStrain?.strain ?? null }) }}
            suggestion={rexPick.current}
            waiting={rexPick.waiting}
            typedAlready={wasTyped(rexMemory, rexPick.current.id, todayIso)}
            showDate={false}
            returnsToPanel={false}
            ask={askRex}
            lab={rexLab}
            hints={REX_HINTS.planificacion}
            onAction={runPlanTarget}
            onDismiss={() => updateRexMemory((m) => dismissSuggestion(m, rexPick.current.id, todayIso))}
            onNext={() => setRexCursor((c) => c + 1)}
            onTyped={() => updateRexMemory((m) => withTyped(m, rexPick.current.id, todayIso))}
          />
        )}
        {showPlanDetail && !session.isRestDay && !editMode && !alreadyCompletedToday && (
          <DayStatusRow
            session={session}
            planned={plannedStrain}
            target={strainTarget}
            fit={planFitResult}
            painFlags={activePainFlags}
            onRemovePain={handleRemovePainFlag}
            hardness={
              alreadyCompletedToday
                ? null
                : { available: canHarder, reason: hardnessUnavailableReason(session), suggestion: hardnessSuggestion?.text, onOpen: () => setShowHardness(true), onReset: () => handleApplyHardness(0) }
            }
            canSwapWod={hasWodBlock}
            onSwapWod={handleRegenerate}
            onLighter={() => handlePickType('recovery')}
            onShowReasons={(session.coachReasons?.length ?? 0) > 0 ? () => setShowReasons(true) : null}
            choose={
              session.date === todayIso && todayWorkLog.length === 0 && session.source !== 'custom' && !session.swapLabel && !session.editedByAthlete
                ? {
                    testDue: levelTestDue(session),
                    lowCheckIn: getReadinessFactor(getReadinessCheckForDate(profile.readinessLog, todayIso)).isLow,
                    onApply: (choice) => handleSaveProfile(withTodayChoice(profile, todayIso, choice)),
                  }
                : null
            }
          />
        )}
      </div>
      {regenNote && <p className="text-xs text-neutral-500">{regenNote}</p>}

      {showHardness && (
        <HardnessSheet
          profile={profile}
          history={history}
          session={session}
          target={strainTarget}
          strainBias={strainBias}
          todayIso={todayIso}
          onApply={handleApplyHardness}
          onClose={() => setShowHardness(false)}
        />
      )}

      {/* El resumen de la sesión hecha vive en el Dashboard («Sesión completada» → Lo que hiciste); aquí solo queda la sesión y lo hecho bajo cada bloque. */}

      {/* «Tu sesión»: la tira de bloques con sus minutos y el esfuerzo previsto frente al objetivo de hoy. */}
      {!editMode && !session.isRestDay && !session.competition?.eventDay && session.source !== 'custom' && (
        <SessionSummaryCard
          session={session}
          minutes={estimateBlockMinutes(session)}
          done={blockDoneMap(session, { completed: alreadyCompletedToday, workDone, wodDone, skipped: skippedParts })}
          planned={plannedStrain?.strain ?? null}
          target={strainTarget ? { low: strainTarget.low, high: strainTarget.high } : null}
        />
      )}

      {/* El aviso de que se acerca un test de nivel. */}
      {!editMode && upcomingNotice && <TestNotice profile={profile} history={history} test={upcomingNotice} postponed={noticePostponed} onPostpone={handlePostponeTest} />}

      {session.competition?.eventDay ? (
        <div className="card flex flex-col gap-2 p-4">
          <p className="flex items-center gap-2 text-lg font-semibold text-white">
            <Trophy size={18} strokeWidth={2.25} className="text-brand-gold" />
            {competitionCountdown(session.competition)}
          </p>
          <p className="text-sm text-neutral-300">{session.competition.guidance}</p>
          <ul className="mt-1 flex flex-col gap-1 text-sm text-neutral-400">
            {(session.coachReasons ?? []).slice(1).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : session.isRestDay ? (
        <div className="card flex flex-col gap-3 p-4">
          <p className="text-neutral-400">Hoy toca descansar. Aprovecha para movilidad ligera o recuperación activa.</p>
          <button
            onClick={() => openCustomEditor()}
            className="flex items-center gap-2 self-start rounded-lg border border-brand-border px-3 py-1.5 text-sm text-neutral-300 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
          >
            <NotebookPen size={15} strokeWidth={2.25} />
            ¿Tienes algo pensado? Añade tu sesión
          </button>
        </div>
      ) : (
        <>
        {!editMode && !alreadyCompletedToday && session.levelTest && (
          <TestDayCard profile={profile} history={history} testKey={session.levelTest.key} date={session.date} onPostpone={handlePostponeTest} />
        )}
        {!editMode && !alreadyCompletedToday && session.levelTestPostponed && (
          <TestPostponed profile={profile} testKey={session.levelTestPostponed.key} reason={session.levelTestPostponed.reason} date={session.date} />
        )}
        {alreadyCompletedToday && session.levelTest && <TestResultCard profile={profile} history={history} testKey={session.levelTest.key} date={session.date} />}
        <DaySessionBlocks
          session={session}
          autoOpenMain={!alreadyCompletedToday}
          completed={alreadyCompletedToday}
          skipped={skippedParts}
          wodDone={wodDone}
          workDone={workDone}
          logged={(() => {
            const h = history.find((e) => e.date === session.date);
            return h ? { rpe: h.rpe, durationMin: h.durationMin, ...(h.freeWod && h.wodResult ? { wod: h.wodResult } : {}) } : null;
          })()}
          editable={editMode}
          onUpdateEntry={handleUpdateEntry}
          onAddEntry={handleAddEntry}
          onRemoveEntry={handleRemoveEntry}
          progress={movementProgress}
          // Sin check-in de RPE en edición ni con el panel de "completar" abierto — ahí el foco es
          // otro, no valorar series ya hechas.
          setFeedbackByIndex={editMode || showCompletePanel ? undefined : sessionCardFeedbackByIndex}
          onRateSet={editMode || showCompletePanel ? undefined : handleRateSet}
        />
        </>
      )}

      {session.strengthProgramLabel && !session.isRestDay && (
        hasWodBlock ? (
          session.wodTag && <p className="text-xs text-neutral-500">WOD añadido — {session.wodTag}.</p>
        ) : (
          <button
            onClick={openAddWodPicker}
            className="flex items-center gap-2 self-start rounded-lg border border-dashed border-brand-border px-3 py-2 text-sm text-neutral-300 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
          >
            <Plus size={15} strokeWidth={2.25} className="text-brand-gold" />
            Añadir WOD (opcional)
          </button>
        )
      )}

      {/* El programa de fuerza que convive con el macro: «¿quieres hacerla hoy?» bajo la sesión del día. */}
      {!editMode && <CompanionRecover profile={profile} todayIso={todayIso} commit={commitCompanion} />}
      {!editMode && <CompanionCard
          profile={profile}
          history={history}
          todayIso={todayIso}
          commit={commitCompanion}
          light={session?.dayLight ? { color: feltLight(session.dayLight), name: LIGHT_LABEL[feltLight(session.dayLight)].name, reason: session.dayLight.reasons?.[0] } : null}
        />}

      {/* El final de la pestaña: «Añadir entreno», siempre en el mismo sitio. */}
      {!editMode && !reviewMode && !otherDraft && (
        <SessionExtras
          profile={profile}
          history={history}
          session={session}
          todayIso={todayIso}
          closed={alreadyCompletedToday}
          onProfile={setProfile}
          onTime={(name) => clockBus.open('other', 'main', name)}
        />
      )}

      {/* La barra fija de abajo: «Empezar» y, con la sesión en marcha, «He acabado la sesión» (el mazo de tarjetas para anotar lo hecho, la misma
          acción que «Anotar lo que hice» de Rex), más «Adaptar», que abre a Rex con lo que cambia la sesión. El hueco deja que el final de la lista
          no quede tapado por la barra. */}
      {showSessionBar && (
        <>
          <div aria-hidden className="h-20" />
          <SessionActionBar started={sessionStarted} onStart={startSession} onFinish={() => openReview()} />
        </>
      )}
      </>
      )}
        </div>
      </div>

      <Modal open={showCustomEditor} onClose={() => setShowCustomEditor(false)} title="Tu sesión de hoy">
        <div className="flex flex-col gap-3">
          <p className="text-xs text-neutral-500">
            Si ya tienes tu propia sesión pensada para hoy, escríbela aquí y el coach la guarda tal cual, sin generar nada nuevo.
          </p>
          <label className="flex flex-col gap-1 text-xs text-neutral-400">
            Nombre (opcional)
            <input
              type="text"
              value={customTitleDraft}
              onChange={(e) => setCustomTitleDraft(e.target.value)}
              placeholder="Ej. Fran a mi manera"
              className="rounded-lg border border-brand-border bg-brand-bg px-3 py-2 text-sm text-white focus:border-brand-gold focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-neutral-400">
            Sesión
            <textarea
              value={customNoteDraft}
              onChange={(e) => setCustomNoteDraft(e.target.value)}
              rows={8}
              placeholder={'21-15-9\nThrusters\nPull-ups'}
              className="rounded-lg border border-brand-border bg-brand-bg px-3 py-2 text-sm text-white focus:border-brand-gold focus:outline-none"
            />
          </label>
          <div className="flex gap-2">
            <button
              onClick={handleSaveCustomSession}
              disabled={!customNoteDraft.trim()}
              className="rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-black shadow-md shadow-brand-orange/20 transition-all duration-200 hover:bg-brand-orange-dark disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              Guardar sesión
            </button>
            <button
              onClick={() => setShowCustomEditor(false)}
              className="rounded-lg border border-brand-border px-4 py-2 text-sm text-neutral-300 transition-colors duration-200 hover:bg-white/5"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>



      <OtherThingModal
        open={showQuickLog}
        onClose={() => setShowQuickLog(false)}
        form={otherForm}
        onChange={(patch) => setOtherForm((prev) => ({ ...prev, ...patch }))}
        onSave={handleConfirmQuickLog}
        onAddLifts={startOtherWithLifts}
        heart={otherHeart}
        onTime={() => {
          setShowQuickLog(false);
          clockBus.open('other', 'main', otherForm.name.trim() || otherKindInfo(otherForm.kind).label);
        }}
        movePreview={otherMove ? otherMove.rows.map((r) => `${dayLabel(r.date, todayIso).replace(/^./, (c) => c.toUpperCase())}: ${r.before} → ${r.after}`) : null}
      />

      <RepeatWodModal
        open={showRepeat}
        onClose={() => setShowRepeat(false)}
        list={repeatableWods}
        onPick={(w) => {
          if (!session || alreadyCompletedToday) return;
          const previous = session;
          const next = applyRepeatedWod(session, w.blocks);
          athleteRepository.saveCachedSession(next);
          setSession(next);
          setShowRepeat(false);
          toast.show(`WOD cambiado a «${w.title}»`, {
            action: {
              label: 'Deshacer',
              run: () => {
                athleteRepository.saveCachedSession(previous);
                setSession(previous);
              },
            },
          });
        }}
      />

      <Modal open={showTypePicker} onClose={() => setShowTypePicker(false)} title="Elige tu sesión de hoy">
        <div className="flex flex-col gap-2">
          <p className="mb-1 text-xs text-neutral-500">
            No tienes por qué seguir siempre lo mismo — elige qué te viene mejor hoy, sin desmontar tu programación.
          </p>
          {isMacroAvailable && (
            <button
              onClick={() => handlePickType('macro')}
              className="flex items-start gap-3 rounded-lg border-2 border-brand-gold bg-brand-gold/10 px-3 py-2.5 text-left"
            >
              <CalendarCheck2 size={17} strokeWidth={2.25} className="mt-0.5 shrink-0 text-brand-gold" />
              <span>
                <span className="flex items-center gap-2">
                  <span className="block text-sm font-semibold text-white">Programación del coach</span>
                  <span className="rounded-full bg-brand-gold px-2 py-0.5 text-[11px] font-semibold text-brand-bg">Recomendado</span>
                </span>
                <span className="block text-xs text-neutral-400">Vuelve a lo que toca hoy según tu macrociclo.</span>
              </span>
            </button>
          )}
          <button
            onClick={() => handlePickType('random')}
            className="flex items-start gap-3 rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left transition-colors duration-200 hover:border-brand-gold"
          >
            <Shuffle size={17} strokeWidth={2.25} className="mt-0.5 shrink-0 text-neutral-400" />
            <span>
              <span className="block text-sm font-semibold text-white">Aleatoria</span>
              <span className="block text-xs text-neutral-500">WOD variado sorpresa — sin cargas basadas en tu PR.</span>
            </span>
          </button>
          <button
            onClick={() => {
              setShowTypePicker(false);
              openCustomEditor();
            }}
            className="flex items-start gap-3 rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left transition-colors duration-200 hover:border-brand-gold"
          >
            <NotebookPen size={17} strokeWidth={2.25} className="mt-0.5 shrink-0 text-neutral-400" />
            <span>
              <span className="block text-sm font-semibold text-white">Propia</span>
              <span className="block text-xs text-neutral-500">Ya tienes tu sesión pensada — escríbela tal cual.</span>
            </span>
          </button>
          <button
            onClick={() => handlePickType('recovery')}
            className="flex items-start gap-3 rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left transition-colors duration-200 hover:border-brand-gold"
          >
            <HeartPulse size={17} strokeWidth={2.25} className="mt-0.5 shrink-0 text-neutral-400" />
            <span>
              <span className="block text-sm font-semibold text-white">Recuperación</span>
              <span className="block text-xs text-neutral-500">Ritmo suave, sin buscar fatiga — para cuando no tienes el día para más.</span>
            </span>
          </button>
        </div>
      </Modal>

      <Modal open={showAddWodPicker} onClose={() => setShowAddWodPicker(false)} title="Añade un WOD a hoy">
        <div className="flex flex-col gap-2">
          {macroWodPreview && macroWodPreview.length > 0 && (
            <button
              onClick={() => handleAddWod('macro')}
              className="flex flex-col items-start gap-2 rounded-lg border-2 border-brand-gold bg-brand-gold/10 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-2">
                <CalendarCheck2 size={16} strokeWidth={2.25} className="shrink-0 text-brand-gold" />
                <span className="text-sm font-semibold text-white">Lo que tocaría hoy</span>
                <span className="rounded-full bg-brand-gold px-2 py-0.5 text-[11px] font-semibold text-brand-bg">De tu macrociclo</span>
              </span>
              <span className="w-full rounded-lg bg-black/25 px-2.5 py-2 text-xs text-neutral-300">
                {macroWodPreview[0].format ?? 'WOD del ciclo (en pausa)'}
              </span>
            </button>
          )}
          <button
            onClick={() => handleAddWod('random')}
            className="flex items-center gap-3 rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left transition-colors duration-200 hover:border-brand-gold"
          >
            <Shuffle size={16} strokeWidth={2.25} className="shrink-0 text-neutral-400" />
            <span className="text-sm font-semibold text-white">Aleatoria</span>
          </button>
          <button
            onClick={() => openCustomEditor('append')}
            className="flex items-center gap-3 rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left transition-colors duration-200 hover:border-brand-gold"
          >
            <NotebookPen size={16} strokeWidth={2.25} className="shrink-0 text-neutral-400" />
            <span className="text-sm font-semibold text-white">Propia</span>
          </button>
          <button
            onClick={() => handleAddWod('recovery')}
            className="flex items-center gap-3 rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left transition-colors duration-200 hover:border-brand-gold"
          >
            <HeartPulse size={16} strokeWidth={2.25} className="shrink-0 text-neutral-400" />
            <span className="text-sm font-semibold text-white">Recuperación</span>
          </button>
        </div>
      </Modal>

      <Modal open={showRex} onClose={() => setShowRex(false)} title="¿Algo ha pasado?">
        <RexSupport
          profile={profile}
          todayIso={todayIso}
          todayDone={alreadyCompletedToday}
          canSwapWod={hasWodBlock && !alreadyCompletedToday}
          canChangeType={!alreadyCompletedToday}
          canHarder={canHarder}
          canEdit={Boolean(session && !session.isRestDay)}
          moreOptions
          noticeCount={noticeSummary.count}
          canDelete={Boolean(session && !alreadyCompletedToday)}
          startNode={supportStart}
          onApply={handleRexApply}
          onAct={handleRexAct}
          onClose={() => {
            setShowRex(false);
            setSupportStart(undefined);
          }}
        />
      </Modal>

      <Modal open={showPainPicker} onClose={() => setShowPainPicker(false)} title="¿Algo te molesta hoy?">
        <div className="flex flex-col gap-4">
          <p className="text-xs text-neutral-500">
            Mientras el aviso esté activo, el coach evita ese patrón de movimiento y sustituye lo que toque por una alternativa —
            avisándote cuando lo haga.
          </p>

          <div className="flex flex-col gap-2">
            {PAIN_AREAS.map((area) => (
              <button
                key={area}
                onClick={() => setPainAreaDraft(area)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors duration-200 ${
                  painAreaDraft === area
                    ? 'border-[1.5px] border-bad bg-bad/10 text-white'
                    : 'border border-brand-border bg-white/[0.03] text-neutral-300 hover:border-bad/50'
                }`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-bad" />
                {PAIN_AREA_LABEL[area]}
              </button>
            ))}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">¿Durante cuánto?</p>
            <div className="flex gap-2">
              {PAIN_DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setPainDurationDraft(opt.value)}
                  className={`flex-1 rounded-lg px-2 py-2 text-center text-xs font-semibold transition-colors duration-200 ${
                    painDurationDraft === opt.value ? 'bg-bad text-brand-bg' : 'border border-brand-border bg-white/[0.03] text-neutral-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleSavePainFlag}
            className="rounded-xl bg-bad px-4 py-2.5 text-sm font-semibold text-brand-bg transition-all duration-200 hover:brightness-110"
          >
            Guardar aviso
          </button>
        </div>
      </Modal>
    </div>
  );
}
