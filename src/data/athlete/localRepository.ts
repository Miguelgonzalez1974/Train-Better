import { updatedWodArchive } from '../../engine/wodFacts';
import { updatedLiftArchive, WORK_LOG_LIMIT } from '../../engine/liftFacts';
import { updatedDayLog } from '../../engine/dayLog';
import { mergeHeartLog } from '../../engine/wodHeart';
import { skillOfEntries, skillResultKey, withSkillMiss, withSkillResult } from '../../engine/skillFocus';
import { AthleteProfile, BodyweightEntry, DailySession, DEFAULT_PROFILE, LevelResult, WodScalingEntry, PrLogEntry, ProgressionRecord, ProgressionSettings, ReadinessCheck, SESSION_GEN_VERSION, SessionHistoryEntry, SetFeedbackEntry, WorkSetEntry } from './types';

import { isExcludedMovement } from '../movements/excluded';
import { stripLegacyNutritionPrefs } from './legacyNutrition';
import { stampPrChanges } from './prSync';

const PROFILE_KEY = 'train-better:profile';
import { historyStamp, painStamp } from './historyStamp';

const HISTORY_KEY = 'train-better:history';
/** @deprecated Solo se lee para migrar el objetivo unico legado a `profile.goals`. */
const LEGACY_GOAL_KEY = 'train-better:goal';
/** @deprecated La cache de sesiones vive en `profile.sessionCache` para que sincronice — solo se lee para migrar lo que hubiera aqui. */
const LEGACY_SESSION_CACHE_KEY = 'train-better:session-cache';
const HISTORY_LIMIT = 30;
/** Registro del WOD (qué se escaló): llega mucho más atrás que el historial. */
const WOD_LOG_LIMIT = 400;
const WOD_GHOSTS_LIMIT = 120;
/** Resultados de WOD para «Tu nivel»: un año de sesiones con holgura. */
const LEVEL_LOG_LIMIT = 400;
/**
 * Antes 60 cuando la cache vivia en su propia clave de localStorage — ahora viaja dentro de
 * `profile.sessionCache` en cada sincronizacion, y nada en la app lee sesiones cacheadas mas alla
 * de "hoy" y la semana en curso (`Planificacion`/`WeekStrip`), asi que un limite mucho menor no
 * pierde funcionalidad y evita cargar cada `pushRemote` con meses de sesiones viejas.
 */
const SESSION_CACHE_LIMIT = 21;
const BODYWEIGHT_LOG_LIMIT = 120;
const READINESS_LOG_LIMIT = 120;
const PR_LOG_LIMIT = 150;
/** Mismo orden de magnitud que los demas logs del perfil: ~4-5 meses de series principales valoradas a 4-5 dias/semana. */
const SET_FEEDBACK_LOG_LIMIT = 120;
/** Resultados de fuerza por sesion y levantamiento: ~2 por sesion, mas de 2 meses a 5 dias/semana. */
const PROGRESSION_LOG_LIMIT = 150;
/** ~6 levantamientos x 5 series x ~10 sesiones recientes — series a series completo del mazo de anotar. */

/** Cubre mas de un año a la maxima frecuencia (6 dias/semana ~ 313/año), con margen. */
const TRAINING_DATES_LOG_LIMIT = 400;

/** Lo registrado de un día: la entrada del historial más lo que se borra con ella (series del mazo de anotar y progresión). */
export interface DaySnapshot {
  date: string;
  entry: SessionHistoryEntry | null;
  workLog: WorkSetEntry[];
  progressionLog: ProgressionRecord[];
}

export interface AthleteRepository {
  getProfile(): AthleteProfile;
  saveProfile(profile: AthleteProfile): void;
  getHistory(): SessionHistoryEntry[];
  appendHistoryEntry(entry: SessionHistoryEntry): void;
  replaceHistory(history: SessionHistoryEntry[]): void;
  /**
   * Borra un unico dia del historial (por si se registro por error) — no toca la sesion
   * cacheada para esa fecha, asi el atleta puede volver a marcarla como completada si quiere.
   * Tambien saca esa fecha de `trainingDatesLog` para que no siga contando en "dias entrenados".
   */
  deleteHistoryEntry(date: string): void;
  /** Lo que `deleteHistoryEntry` quita de un día (la entrada, las series anotadas y el resultado de progresión), para poder devolverlo con `restoreDay`. */
  snapshotDay(date: string): DaySnapshot;
  /** Devuelve lo que quitó `deleteHistoryEntry` («Volver a registrar»). false si no hay nada que devolver o ese día ya tiene otro registro. */
  restoreDay(snapshot: DaySnapshot): boolean;
  /** Rellena a posteriori el testLoadKg de un dia ya registrado — para cuando una estimacion de e1RM (ver src/engine/e1rm.ts) se confirma despues de guardar la sesion, y el punto debil/progreso de objetivo (que leen testLoadKg) tambien deben verlo. */
  updateHistoryTestLoad(date: string, testLoadKg: number): void;
  /** Decir (después) qué se escaló del WOD de un día: lo guarda en su entrada, en el registro del WOD y en los resultados escalados de «Tu nivel». */
  updateHistoryScaling(date: string, scaling: WodScalingEntry[], scaled: LevelResult[]): void;
  getCachedSession(dateIso: string): DailySession | null;
  saveCachedSession(session: DailySession): void;
  /** Descarta la sesion planificada de un dia (sin tocar el historial) para volver a elegir de cero. */
  deleteCachedSession(dateIso: string): void;
  /**
   * Borra las sesiones cacheadas cuya fecha cae en [startDateIso, endDateIso] (ambos inclusive) —
   * para cuando se elimina el macrociclo o programa que las genero, y sus entrenos periodizados no
   * deben seguir mostrandose. Respeta las sesiones propias (`source: 'custom'`) y las elegidas a
   * mano (`swapLabel`): esas no dependen de ninguna estructura.
   */
  deleteCachedSessionsInRange(startDateIso: string, endDateIso: string): void;
  getBodyweightLog(): BodyweightEntry[];
  appendBodyweightEntry(entry: BodyweightEntry): void;
  getReadinessLog(): ReadinessCheck[];
  saveReadinessCheck(entry: ReadinessCheck): void;
  getSetFeedbackLog(): SetFeedbackEntry[];
  /** Registra (o sustituye, por dia+movimiento) el feedback en caliente de una primera serie de trabajo. */
  appendSetFeedbackEntry(entry: SetFeedbackEntry): void;
  /** Deshace el feedback de una serie (el atleta pulsa "cambiar" y no vuelve a elegir). */
  deleteSetFeedbackEntry(date: string, movementId: string): void;
  /** Anota (o sustituye, por dia+movimiento) como salio cada levantamiento de fuerza al cerrar la sesion — ver engine/progression.ts. */
  appendProgressionRecords(entries: ProgressionRecord[]): void;
  /** Guarda los ajustes de la progresion por resultados que el atleta acepta o rechaza. */
  saveProgressionSettings(settings: ProgressionSettings): void;
  getWorkLog(): WorkSetEntry[];
  /** Registra (o sustituye, por date+movementId+setNumber) una serie de trabajo marcada en el mazo de anotar. */
  saveWorkSet(entry: WorkSetEntry): void;
  /** Quita una serie registrada (el atleta la desmarca). */
  clearWorkSet(date: string, movementId: string, setNumber: number): void;
  /** Borra todas las series registradas de un dia — al deshacer/borrar esa sesion. */
  clearWorkLogForDate(date: string): void;
  /**
   * Borra historial de sesiones, cache de sesiones generadas, contador de dias entrenados y
   * pone los PRs a 0 — para arrancar un macrociclo nuevo sin datos previos influyendo en el
   * calculo de carga (ACWR), la rotacion de patrones o los reintentos de benchmarks. No toca
   * `macrocycles`, `goals` ni `bodyweightLog`.
   */
  resetTrainingData(): void;
}

/** El perfil con el resumen diario de cada levantamiento al día (`touched`: los días cuyas series han cambiado). */
function withLiftArchive(profile: AthleteProfile, touched: string[]): AthleteProfile {
  const sources = { workLog: profile.workLog ?? [], progressionLog: profile.progressionLog ?? [], history: readJson<SessionHistoryEntry[]>(HISTORY_KEY, []) };
  return { ...profile, liftArchive: updatedLiftArchive(profile.liftArchive, sources, touched) };
}

function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Perfiles guardados antes de soportar varios macrociclos/objetivos tenian `mesocycleStartDate`
 * (una fecha suelta) y un objetivo unico bajo su propia clave. Se migran una sola vez a las listas
 * nuevas la primera vez que se lee el perfil, para no perder configuracion ya guardada.
 */
function migrateProfile(raw: AthleteProfile & { mesocycleStartDate?: string }): AthleteProfile {
  const profile: AthleteProfile = { ...DEFAULT_PROFILE, ...raw };

  if (!raw.macrocycles) {
    if (raw.mesocycleStartDate) {
      const start = new Date(raw.mesocycleStartDate);
      const end = new Date(start);
      end.setMonth(end.getMonth() + 6);
      profile.macrocycles = [{ id: 'legacy', label: 'Macrociclo', startDate: raw.mesocycleStartDate, endDate: formatIsoDate(end) }];
    } else {
      profile.macrocycles = [];
    }
  }

  if (!raw.goals) {
    const legacyGoal = readJson<(AthleteProfile['goals'][number] & { id?: string }) | null>(LEGACY_GOAL_KEY, null);
    profile.goals = legacyGoal ? [{ ...legacyGoal, id: legacyGoal.id ?? 'legacy' }] : [];
  }

  // La cache de sesiones vivia en su propia clave de localStorage (nunca sincronizaba) — se pliega
  // dentro del perfil una sola vez para no perder lo que ya hubiera cacheado este dispositivo.
  if (!raw.sessionCache) {
    profile.sessionCache = pruneSessionCache(readJson<Record<string, DailySession>>(LEGACY_SESSION_CACHE_KEY, {}));
  }

  // Un objetivo de gimnásticos sobre un movimiento excluido (pistol) ya no tiene progresión que programar: se quita
  // para que no quede un objetivo huérfano en Objetivos. `mergeProfile` puede volver a traerlo de otro dispositivo; se
  // limpia otra vez al leer.
  if (profile.goals?.some((g) => g.movementId && isExcludedMovement(g.movementId))) {
    profile.goals = profile.goals.filter((g) => !(g.movementId && isExcludedMovement(g.movementId)));
  }

  // Los menús del día y de la semana ya no existen: sus datos guardados se descartan (el diario y los alimentos
  // propios se conservan). Se escribe de nuevo en el siguiente guardado.
  if (profile.nutritionPrefs) {
    const clean = stripLegacyNutritionPrefs(profile.nutritionPrefs);
    if (clean !== profile.nutritionPrefs) profile.nutritionPrefs = clean;
  }

  return profile;
}

/**
 * Mantiene `prLog` al dia: cada vez que un valor de `prs`/`variantPrs` cambia (test real, e1RM
 * confirmado o edicion manual — todos pasan por `saveProfile`), añade un punto. La PRIMERA vez que
 * hay PRs y no hay log (alta, o tras `resetTrainingData`) siembra un punto base por cada
 * levantamiento con peso, para tener desde donde medir el progreso. No registra ceros ni un cambio
 * que deje el valor igual que el ultimo punto ya registrado.
 */
function appendPrChanges(prev: AthleteProfile, next: AthleteProfile): PrLogEntry[] {
  const log = [...(next.prLog ?? prev.prLog ?? [])];
  const today = formatIsoDate(new Date());
  const lastKgByKey = new Map<string, number>();
  for (const entry of log) lastKgByKey.set(entry.key, entry.kg);

  const pairs: [string, number | undefined, number | undefined][] = [];
  for (const key of Object.keys(next.prs) as (keyof AthleteProfile['prs'])[]) {
    pairs.push([key, prev.prs?.[key], next.prs[key]]);
  }
  for (const key of Object.keys(next.variantPrs ?? {})) {
    const k = key as keyof NonNullable<AthleteProfile['variantPrs']>;
    pairs.push([key, prev.variantPrs?.[k], next.variantPrs?.[k]]);
  }

  const seedingBaseline = log.length === 0;
  for (const [key, before, after] of pairs) {
    if (typeof after !== 'number' || after <= 0) continue;
    if (seedingBaseline) {
      log.push({ date: today, key, kg: after });
      lastKgByKey.set(key, after);
      continue;
    }
    if (after === before) continue;
    if (lastKgByKey.get(key) === after) continue;
    log.push({ date: today, key, kg: after });
    lastKgByKey.set(key, after);
  }

  return log.slice(-PR_LOG_LIMIT);
}

/** Fecha ISO local de "hoy" — mismo formato que `toLocalIsoDate` del motor, calculado aqui sin importar `engine/` (esta capa de datos se mantiene independiente). */
function localTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Evita que la cache de sesiones generadas crezca sin limite con el tiempo — recortando a las
 * `SESSION_CACHE_LIMIT` fechas mas CERCANAS a hoy (para adelante y para atras), no las
 * alfabeticamente mas recientes. Bug real: WeekStrip cachea dias futuros lejanos al
 * previsualizarlos; con 21+ de esos, "hoy" quedaba como la fecha mas "antigua" en orden de texto
 * (por detras de un monton de fechas futuras) y se recortaba — la sesion de hoy, ya entrenada,
 * desaparecia de la cache. Hoy nunca se recorta, pase lo que pase con el cupo.
 */
function pruneSessionCache(cache: Record<string, DailySession>): Record<string, DailySession> {
  const dates = Object.keys(cache);
  if (dates.length <= SESSION_CACHE_LIMIT) return cache;
  const today = localTodayIso();
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  const distance = (d: string) => Math.abs(new Date(`${d}T00:00:00`).getTime() - todayMs);
  const kept = new Set([...dates].sort((a, b) => distance(a) - distance(b)).slice(0, SESSION_CACHE_LIMIT));
  kept.add(today);
  const pruned: Record<string, DailySession> = {};
  for (const date of dates) if (kept.has(date)) pruned[date] = cache[date];
  return pruned;
}

export const localAthleteRepository: AthleteRepository = {
  getProfile() {
    const raw = readJson<AthleteProfile & { mesocycleStartDate?: string }>(PROFILE_KEY, DEFAULT_PROFILE);
    return migrateProfile(raw);
  },
  saveProfile(profile) {
    const prev = migrateProfile(readJson<AthleteProfile & { mesocycleStartDate?: string }>(PROFILE_KEY, DEFAULT_PROFILE));
    const prLog = appendPrChanges(prev, profile);
    const prsAt = stampPrChanges(prev, profile);
    // El pulso de los WOD solo crece: una pantalla con el perfil de antes de grabarlo no puede borrarlo al guardar.
    const wodHeartLog = prev.wodHeartLog || profile.wodHeartLog ? mergeHeartLog(prev.wodHeartLog, profile.wodHeartLog) : undefined;
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, prLog, ...(prsAt ? { prsAt } : {}), ...(wodHeartLog ? { wodHeartLog } : {}) }));
  },
  getHistory() {
    return readJson<SessionHistoryEntry[]>(HISTORY_KEY, []);
  },
  appendHistoryEntry(entry) {
    const history = readJson<SessionHistoryEntry[]>(HISTORY_KEY, []);
    const updated = [...history, entry].slice(-HISTORY_LIMIT);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));

    const profile = localAthleteRepository.getProfile();
    // Las fichas del Escáner se archivan, también las de la sesión que ahora sale del historial.
    const wodArchive = updatedWodArchive(profile.wodArchive, [...history, entry], profile.prs);
    const liftArchive = updatedLiftArchive(profile.liftArchive, { workLog: profile.workLog ?? [], progressionLog: profile.progressionLog ?? [], history: [...history, entry] });
    const trainingDatesLog = [...new Set([...(profile.trainingDatesLog ?? []), entry.date])]
      .sort()
      .slice(-TRAINING_DATES_LOG_LIMIT);
    // El resumen por apartados de cada día (para el calendario), de todas las sesiones que aún se pueden leer enteras.
    const dayLog = updatedDayLog(profile.dayLog, [...history, entry], profile.sessionCache, profile.workLog ?? []);
    // Si ese día estaba marcado como descanso elegido y al final se entrenó, la marca sobra.
    const restDates = profile.restDates?.filter((d) => d !== entry.date);
    // Skill marcado como no hecho: se apunta de qué habilidad era, para que una semana entera sin ella no cuente.
    const skillIds = (profile.sessionCache?.[entry.date]?.blocks ?? []).filter((b) => b.block === 'skill').map((b) => b.movementId);
    const skillSkipped = entry.skipped?.some((p) => p.block === 'skill') ?? false;
    const skillKey = skillOfEntries(skillIds);
    const skillFocus = withSkillResult(withSkillMiss(profile.skillFocus, entry.date, skillSkipped ? skillKey : null), entry.date, skillResultKey(skillIds, profile.goals, entry.date), skillSkipped ? null : (entry.skillOutcome ?? null));
    // El escalado del WOD anotado al cerrar la sesión también va al registro largo (una línea por fecha).
    const wodLog = entry.wodScaling !== undefined && (entry.wodMovementIds?.length ?? 0) > 0
      ? [...(profile.wodLog ?? []).filter((e) => e.date !== entry.date), { date: entry.date, movementIds: entry.wodMovementIds as string[], scaling: entry.wodScaling, ...(entry.wodResult?.capped || entry.wodResult2?.capped ? { capped: true } : {}), ...(entry.wodFeel ? { feel: entry.wodFeel } : {}) }].sort((a, b) => a.date.localeCompare(b.date)).slice(-WOD_LOG_LIMIT)
      : profile.wodLog;
    // Los parciales del WOD (modo fantasma) también van al registro largo: una entrada por fecha y parte.
    const wodGhosts = entry.wodSplits && entry.wodSplits.length > 0
      ? [...(profile.wodGhosts ?? []).filter((g) => g.date !== entry.date), ...entry.wodSplits].sort((a, b) => a.date.localeCompare(b.date) || a.part - b.part).slice(-WOD_GHOSTS_LIMIT)
      : profile.wodGhosts;
    // Los resultados de WOD que cuentan para «Tu nivel» también van al registro largo (el historial solo guarda 30 sesiones).
    const levelLog = entry.levelResults && entry.levelResults.length > 0
      ? [...(profile.levelLog ?? []).filter((r) => r.date !== entry.date), ...entry.levelResults].sort((a, b) => a.date.localeCompare(b.date) || a.part - b.part).slice(-LEVEL_LOG_LIMIT)
      : profile.levelLog;
    // Los escalados con descuento van aparte (`levelLog` es solo Rx).
    const levelScaledLog = entry.levelScaled && entry.levelScaled.length > 0
      ? [...(profile.levelScaledLog ?? []).filter((r) => r.date !== entry.date), ...entry.levelScaled].sort((a, b) => a.date.localeCompare(b.date) || a.part - b.part).slice(-LEVEL_LOG_LIMIT)
      : profile.levelScaledLog;
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, trainingDatesLog, dayLog, ...(wodLog ? { wodLog } : {}), ...(wodGhosts ? { wodGhosts } : {}), ...(levelLog ? { levelLog } : {}), ...(levelScaledLog ? { levelScaledLog } : {}), ...(restDates ? { restDates } : {}), ...(skillFocus ? { skillFocus } : {}), ...(wodArchive.length > 0 ? { wodArchive } : {}), ...(liftArchive.length > 0 ? { liftArchive } : {}) }));
  },
  replaceHistory(history) {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-HISTORY_LIMIT)));
  },
  snapshotDay(date) {
    const profile = localAthleteRepository.getProfile();
    return {
      date,
      entry: readJson<SessionHistoryEntry[]>(HISTORY_KEY, []).find((e) => e.date === date) ?? null,
      workLog: (profile.workLog ?? []).filter((e) => e.date === date),
      progressionLog: (profile.progressionLog ?? []).filter((e) => e.date === date),
    };
  },
  restoreDay(snapshot) {
    const history = readJson<SessionHistoryEntry[]>(HISTORY_KEY, []);
    if (!snapshot.entry || history.some((e) => e.date === snapshot.date)) return false;
    // Devuelve la entrada (que también rehace los días entrenados, el registro del WOD y los parciales) y la deja en su sitio por fecha.
    localAthleteRepository.appendHistoryEntry(snapshot.entry);
    const sorted = [...readJson<SessionHistoryEntry[]>(HISTORY_KEY, [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(sorted));
    const profile = localAthleteRepository.getProfile();
    const workLog = [...(profile.workLog ?? []).filter((e) => e.date !== snapshot.date), ...snapshot.workLog].slice(-WORK_LOG_LIMIT);
    const progressionLog = [...(profile.progressionLog ?? []).filter((e) => e.date !== snapshot.date), ...snapshot.progressionLog].slice(-PROGRESSION_LOG_LIMIT);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(withLiftArchive({ ...profile, workLog, progressionLog }, [snapshot.date])));
    return true;
  },
  deleteHistoryEntry(date) {
    const history = readJson<SessionHistoryEntry[]>(HISTORY_KEY, []);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.filter((entry) => entry.date !== date)));

    const profile = localAthleteRepository.getProfile();
    const trainingDatesLog = (profile.trainingDatesLog ?? []).filter((d) => d !== date);
    const skillFocus = withSkillResult(withSkillMiss(profile.skillFocus, date, null), date, null, null);
    const workLog = (profile.workLog ?? []).filter((e) => e.date !== date);
    // Si se deshace la sesion, su resultado de progresion tampoco cuenta.
    const progressionLog = (profile.progressionLog ?? []).filter((e) => e.date !== date);
    const wodLog = profile.wodLog?.filter((e) => e.date !== date);
    const wodGhosts = profile.wodGhosts?.filter((g) => g.date !== date);
    const levelLog = profile.levelLog?.filter((r) => r.date !== date);
    const levelScaledLog = profile.levelScaledLog?.filter((r) => r.date !== date);
    const wodArchive = profile.wodArchive?.filter((f) => f.date !== date);
    const liftArchive = profile.liftArchive?.filter((f) => f.date !== date);
    const dayLog = profile.dayLog?.filter((d) => d.date !== date);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, ...(dayLog ? { dayLog } : {}), trainingDatesLog, workLog, progressionLog, ...(skillFocus ? { skillFocus } : {}), ...(wodLog ? { wodLog } : {}), ...(wodGhosts ? { wodGhosts } : {}), ...(levelLog ? { levelLog } : {}), ...(levelScaledLog ? { levelScaledLog } : {}), ...(wodArchive ? { wodArchive } : {}), ...(liftArchive ? { liftArchive } : {}) }));
  },
  updateHistoryScaling(date, scaling, scaled) {
    const history = readJson<SessionHistoryEntry[]>(HISTORY_KEY, []);
    const entry = history.find((e) => e.date === date);
    if (!entry) return;
    const next: SessionHistoryEntry = { ...entry, rxOrScaled: 'scaled', wodScaling: scaling, ...(scaled.length > 0 ? { levelScaled: scaled } : { levelScaled: undefined }) };
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.map((e) => (e.date === date ? next : e))));
    const profile = localAthleteRepository.getProfile();
    const wodLog = (next.wodMovementIds?.length ?? 0) > 0
      ? [...(profile.wodLog ?? []).filter((e) => e.date !== date), { date, movementIds: next.wodMovementIds as string[], scaling, ...(next.wodResult?.capped || next.wodResult2?.capped ? { capped: true } : {}), ...(next.wodFeel ? { feel: next.wodFeel } : {}) }].sort((a, b) => a.date.localeCompare(b.date)).slice(-WOD_LOG_LIMIT)
      : profile.wodLog;
    const levelScaledLog = [...(profile.levelScaledLog ?? []).filter((r) => r.date !== date), ...scaled].sort((a, b) => a.date.localeCompare(b.date) || a.part - b.part).slice(-LEVEL_LOG_LIMIT);
    const wodArchive = updatedWodArchive(profile.wodArchive, [next], profile.prs);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, ...(wodLog ? { wodLog } : {}), levelScaledLog, ...(wodArchive.length > 0 ? { wodArchive } : {}) }));
  },
  updateHistoryTestLoad(date, testLoadKg) {
    const history = readJson<SessionHistoryEntry[]>(HISTORY_KEY, []);
    const updated = history.map((entry) => (entry.date === date ? { ...entry, testLoadKg } : entry));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    localStorage.setItem(PROFILE_KEY, JSON.stringify(withLiftArchive(localAthleteRepository.getProfile(), [])));
  },
  getCachedSession(dateIso) {
    const cache = localAthleteRepository.getProfile().sessionCache ?? {};
    return cache[dateIso] ?? null;
  },
  saveCachedSession(session) {
    const profile = localAthleteRepository.getProfile();
    const cache = { ...(profile.sessionCache ?? {}) };
    // Sella con la version del motor con la que se genero — ver `SESSION_GEN_VERSION`.
    // Y con la huella del historial del momento — solo la primera vez: una sesion que ya la trae
    // (releida de la cache y vuelta a guardar) conserva la suya, no se "rejuvenece" con historial nuevo.
    const genHistoryStamp = session.genHistoryStamp ?? historyStamp(readJson<SessionHistoryEntry[]>(HISTORY_KEY, []));
    // Y con la de los avisos de molestia de esa fecha — igual, solo la primera vez.
    const genPainStamp = session.genPainStamp ?? painStamp(profile.painFlags, session.date);
    cache[session.date] = { ...session, genVersion: SESSION_GEN_VERSION, genHistoryStamp, genPainStamp };
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, sessionCache: pruneSessionCache(cache) }));
  },
  deleteCachedSession(dateIso) {
    const profile = localAthleteRepository.getProfile();
    const sessionCache = { ...(profile.sessionCache ?? {}) };
    delete sessionCache[dateIso];
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, sessionCache }));
  },
  deleteCachedSessionsInRange(startDateIso, endDateIso) {
    const profile = localAthleteRepository.getProfile();
    const sessionCache = { ...(profile.sessionCache ?? {}) };
    let changed = false;
    for (const [date, session] of Object.entries(sessionCache)) {
      if (date < startDateIso || date > endDateIso) continue;
      if (session.source === 'custom' || session.swapLabel) continue;
      delete sessionCache[date];
      changed = true;
    }
    if (changed) localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, sessionCache }));
  },
  getBodyweightLog() {
    return localAthleteRepository.getProfile().bodyweightLog ?? [];
  },
  appendBodyweightEntry(entry) {
    const profile = localAthleteRepository.getProfile();
    const withoutSameDate = (profile.bodyweightLog ?? []).filter((e) => e.date !== entry.date);
    const bodyweightLog = [...withoutSameDate, entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-BODYWEIGHT_LOG_LIMIT);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, bodyweightLog }));
  },
  getReadinessLog() {
    return localAthleteRepository.getProfile().readinessLog ?? [];
  },
  saveReadinessCheck(entry) {
    const profile = localAthleteRepository.getProfile();
    const withoutSameDate = (profile.readinessLog ?? []).filter((e) => e.date !== entry.date);
    const readinessLog = [...withoutSameDate, entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-READINESS_LOG_LIMIT);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, readinessLog }));
  },
  getSetFeedbackLog() {
    return localAthleteRepository.getProfile().setFeedbackLog ?? [];
  },
  appendSetFeedbackEntry(entry) {
    const profile = localAthleteRepository.getProfile();
    const withoutSame = (profile.setFeedbackLog ?? []).filter((e) => !(e.date === entry.date && e.movementId === entry.movementId));
    const setFeedbackLog = [...withoutSame, entry]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-SET_FEEDBACK_LOG_LIMIT);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, setFeedbackLog }));
  },
  deleteSetFeedbackEntry(date, movementId) {
    const profile = localAthleteRepository.getProfile();
    const setFeedbackLog = (profile.setFeedbackLog ?? []).filter((e) => !(e.date === date && e.movementId === movementId));
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, setFeedbackLog }));
  },
  appendProgressionRecords(entries) {
    if (entries.length === 0) return;
    const profile = localAthleteRepository.getProfile();
    const replaced = new Set(entries.map((e) => `${e.date}|${e.movementId}`));
    const kept = (profile.progressionLog ?? []).filter((e) => !replaced.has(`${e.date}|${e.movementId}`));
    const progressionLog = [...kept, ...entries].sort((a, b) => a.date.localeCompare(b.date)).slice(-PROGRESSION_LOG_LIMIT);
    // El RPE va en el resumen del día; solo se rehace si sus series siguen en el registro.
    const logged = new Set((profile.workLog ?? []).map((s) => s.date));
    localStorage.setItem(PROFILE_KEY, JSON.stringify(withLiftArchive({ ...profile, progressionLog }, entries.map((e) => e.date).filter((d) => logged.has(d)))));
  },
  saveProgressionSettings(settings) {
    const profile = localAthleteRepository.getProfile();
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, progressionSettings: settings }));
  },
  getWorkLog() {
    return localAthleteRepository.getProfile().workLog ?? [];
  },
  saveWorkSet(entry) {
    const profile = localAthleteRepository.getProfile();
    const without = (profile.workLog ?? []).filter(
      (e) => !(e.date === entry.date && e.movementId === entry.movementId && e.setNumber === entry.setNumber),
    );
    const all = [...without, entry].sort((a, b) => a.date.localeCompare(b.date));
    // El resumen se hace antes de recortar el registro: lo que se va a caer queda archivado entero.
    const { liftArchive } = withLiftArchive({ ...profile, workLog: all }, [entry.date]);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, workLog: all.slice(-WORK_LOG_LIMIT), liftArchive }));
  },
  clearWorkSet(date, movementId, setNumber) {
    const profile = localAthleteRepository.getProfile();
    const workLog = (profile.workLog ?? []).filter(
      (e) => !(e.date === date && e.movementId === movementId && e.setNumber === setNumber),
    );
    localStorage.setItem(PROFILE_KEY, JSON.stringify(withLiftArchive({ ...profile, workLog }, [date])));
  },
  clearWorkLogForDate(date) {
    const profile = localAthleteRepository.getProfile();
    const workLog = (profile.workLog ?? []).filter((e) => e.date !== date);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(withLiftArchive({ ...profile, workLog }, [date])));
  },
  resetTrainingData() {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([]));
    const profile = localAthleteRepository.getProfile();
    const prs: AthleteProfile['prs'] = {
      backSquat: 0,
      frontSquat: 0,
      benchPress: 0,
      deadlift: 0,
      strictPress: 0,
      clean: 0,
      snatch: 0,
      cleanAndJerk: 0,
    };
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({
        ...profile,
        prs,
        variantPrs: {},
        // El borrado es un cambio de ahora: las marcas antiguas de otro dispositivo no vuelven.
        prsAt: Object.fromEntries([...Object.keys(prs), ...Object.keys(profile.variantPrs ?? {})].map((k) => [k, Date.now()])),
        trainingDatesLog: [],
        prLog: [],
        setFeedbackLog: [],
        progressionLog: [],
        workLog: [],
        // Los informes del Escáner salen de aquí: sin entrenos, también vacíos.
        wodArchive: [],
        liftArchive: [],
        dayLog: [],
        sessionCache: {},
      }),
    );
  },
};
