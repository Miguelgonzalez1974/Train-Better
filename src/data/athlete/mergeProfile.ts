import { WOD_ARCHIVE_LIMIT, wodFactKey } from '../../engine/wodFacts';
import { LIFT_ARCHIVE_LIMIT, liftFactKey, WORK_LOG_LIMIT } from '../../engine/liftFacts';
import { DAY_LOG_LIMIT } from '../../engine/dayLog';
import { mergeHeartLog } from '../../engine/wodHeart';
import type { AthleteProfile, DailySession, DiagnosisAreaKey, DiagnosisCheck, ExtraFoodEntry, MenuSwap, SessionHistoryEntry, StrainTarget, WorkSetEntry } from './types';
import { REST_DATES_LIMIT } from '../../engine/restDays';
import { mergePrs } from './prSync';

/**
 * Fusion de dos estados del atleta (remoto y local) para la sincronizacion. Antes cada `pushRemote`
 * subia el perfil local entero con un `upsert` ciego: si dos dispositivos escribian entre dos
 * `pull`, el ultimo en subir pisaba los cambios del otro (se han perdido worksets, pesajes y cache
 * de sesiones asi). Ahora `pushRemote` lee lo remoto, lo fusiona con lo local y sube el resultado.
 *
 * Criterio: los campos "de log" (worklog, pesajes, historial, cache...) son estructuras de
 * append/upsert-por-clave -> se unen por clave. Los campos "de config" (PRs, macros, objetivos...)
 * son cambios deliberados y poco frecuentes -> gana el local (el dispositivo que acaba de tocarlo).
 *
 * BORRADOS: una union pura revive siempre lo que borras (el remoto aun lo tiene y vuelve en el siguiente
 * `pushRemote`: asi no se podia borrar un macrociclo, un objetivo o un apunte del diario). Por eso la fusion es de
 * tres vias: `SyncBase` guarda las claves de la ultima sincronizacion y lo que estaba ahi y ya no esta en el local
 * (borrado aqui) o en el remoto (borrado en otro dispositivo) se elimina del resultado. Sin base (primera
 * sincronizacion del dispositivo) se comporta como la union de siempre.
 */

/** Claves de lo que habia en la ultima sincronizacion, para distinguir "lo borraron" de "aun no ha llegado". */
export interface SyncBase {
  macrocycles?: string[];
  goals?: string[];
  strengthPrograms?: string[];
  customComplexes?: string[];
  customFoods?: string[];
  /** Ids de lo que Rex recuerda (`AthleteProfile.rexNotes`). */
  rexNotes?: string[];
  /** `fecha|id` de cada apunte del diario de nutricion. */
  extraFoods?: string[];
  workLog?: string[];
  setFeedbackLog?: string[];
  /** Resultados de progresion de fuerza (echa|movimiento). */
  progressionLog?: string[];
  history?: string[];
  /** Fechas marcadas como descanso elegido (`AthleteProfile.restDates`). */
  restDates?: string[];
  /** Ids de los entrenos añadidos a mano (`AthleteProfile.workouts`). */
  workouts?: string[];
  /** Ids de las rutinas de movilidad (`AthleteProfile.mobilityLog`). */
  mobilityLog?: string[];
  /** `fecha|test` de los tests de nivel (`AthleteProfile.levelTests`). */
  levelTests?: string[];
  /** `fecha|parte` de las fichas de WOD del Escáner (`AthleteProfile.wodArchive`). */
  wodArchive?: string[];
  /** `fecha|movimiento` de los resúmenes de fuerza del Escáner (`AthleteProfile.liftArchive`). */
  liftArchive?: string[];
  /** Fechas de los resúmenes por día del calendario (`AthleteProfile.dayLog`). */
  dayLog?: string[];
  /** Fecha de inicio de la rampa de vuelta que habia (null si no habia). */
  rampStart?: string | null;
}

const workKey = (e: WorkSetEntry) => `${e.date}|${e.movementId}|${e.setNumber}`;
const feedbackKey = (e: { date: string; movementId: string }) => `${e.date}|${e.movementId}`;
const testKey = (e: { date: string; key: string }) => `${e.date}|${e.key}`;

/** Foto de las claves del estado ya fusionado, para la siguiente fusion. */
export function snapshotSyncBase(profile: AthleteProfile, history: SessionHistoryEntry[]): SyncBase {
  return {
    macrocycles: profile.macrocycles.map((m) => m.id),
    goals: profile.goals.map((g) => g.id),
    strengthPrograms: (profile.strengthPrograms ?? []).map((p) => p.id),
    customComplexes: (profile.customComplexes ?? []).map((c) => c.id),
    customFoods: (profile.nutritionPrefs?.customFoods ?? []).map((f) => f.id),
    rexNotes: (profile.rexNotes ?? []).map((n) => n.id),
    extraFoods: Object.entries(profile.nutritionPrefs?.extraFoods ?? {}).flatMap(([iso, list]) => list.map((e) => `${iso}|${e.id}`)),
    workLog: (profile.workLog ?? []).map(workKey),
    setFeedbackLog: (profile.setFeedbackLog ?? []).map(feedbackKey),
    progressionLog: (profile.progressionLog ?? []).map(feedbackKey),
    history: history.map((h) => h.date),
    restDates: profile.restDates ?? [],
    workouts: (profile.workouts ?? []).map((w) => w.id),
    mobilityLog: (profile.mobilityLog ?? []).map((m) => m.id),
    levelTests: (profile.levelTests ?? []).map(testKey),
    wodArchive: (profile.wodArchive ?? []).map(wodFactKey),
    liftArchive: (profile.liftArchive ?? []).map(liftFactKey),
    dayLog: (profile.dayLog ?? []).map((d) => d.date),
    rampStart: profile.intensityRamp?.startDate ?? null,
  };
}

/**
 * Quita del resultado de la union lo que se borro desde la ultima sincronizacion: estaba en la base y ya no esta en el
 * local (lo borraste aqui) o en el remoto (lo borraron en otro dispositivo). Lo que no estaba en la base es nuevo y se conserva.
 */
function dropDeleted<T>(merged: T[], keyOf: (x: T) => string, baseKeys: string[] | undefined, remote: T[] | undefined, local: T[] | undefined): T[] {
  if (!baseKeys || baseKeys.length === 0) return merged;
  const base = new Set(baseKeys);
  const inRemote = new Set((remote ?? []).map(keyOf));
  const inLocal = new Set((local ?? []).map(keyOf));
  return merged.filter((x) => {
    const k = keyOf(x);
    return !base.has(k) || (inRemote.has(k) && inLocal.has(k));
  });
}

/** Los recuerdos de tiempo se quedan en uno por día de la semana (el más reciente, y a igual fecha el último de la lista). */
function mergeRexNotes(notes: NonNullable<AthleteProfile['rexNotes']>): NonNullable<AthleteProfile['rexNotes']> {
  const lastTimeById = new Map<number, string>();
  for (const n of notes) if (n.kind === 'tiempo') lastTimeById.set(n.weekday, n.id);
  return notes.filter((n) => n.kind !== 'tiempo' || lastTimeById.get(n.weekday) === n.id);
}

/**
 * El progreso de un programa que convive con el macro (qué sesión toca) no se pisa: si el mismo programa está en los dos sitios, vale
 * el estado del que va más adelantado (mayor puntero); a igualdad, gana el local. Lo demás del programa sigue la regla de config.
 */
function mergeCompanionProgress<T extends { id: string; companion?: { cursor: number } }>(merged: T[], remote: T[] | undefined, local: T[] | undefined): T[] {
  return merged.map((p) => {
    const r = remote?.find((x) => x.id === p.id)?.companion;
    const l = local?.find((x) => x.id === p.id)?.companion;
    if (!r || !l) return p;
    return { ...p, companion: r.cursor > l.cursor ? r : l };
  });
}

// Topes — mismos valores que en `localRepository.ts` (una union fusionada puede superarlos).
const HISTORY_LIMIT = 30;
const SESSION_CACHE_LIMIT = 21;
const BODYWEIGHT_LOG_LIMIT = 120;
const READINESS_LOG_LIMIT = 120;
const PR_LOG_LIMIT = 150;
const SET_FEEDBACK_LOG_LIMIT = 120;
/** Igual que en localRepository.ts. */
const PROGRESSION_LOG_LIMIT = 150;
const TRAINING_DATES_LOG_LIMIT = 400;
/** ~8-9 semanas de bloqueos (7 fechas cada una) — mas que de sobra, ver `pruneByProximityToToday`. */
const WEEKLY_LOCKS_LIMIT = 60;

const NUTRITION_CUSTOM_FOODS_LIMIT = 200;
const NUTRITION_EXTRA_DAYS_LIMIT = 60;
const NUTRITION_EXTRAS_PER_DAY_LIMIT = 50;

const REGEN_VARIANTS_LIMIT = 14;
const WORKOUTS_LIMIT = 200;
const NIGHT_LOG_LIMIT = 120;

/** Union de las veces que se regenero cada dia: gana la mayor, y solo se guardan las fechas mas recientes. */
function mergeRegenVariants(remote?: Record<string, number>, local?: Record<string, number>): Record<string, number> | undefined {
  const merged: Record<string, number> = { ...(remote ?? {}) };
  for (const [date, n] of Object.entries(local ?? {})) merged[date] = Math.max(merged[date] ?? 0, n);
  return Object.keys(merged).length === 0 ? undefined : keepLatestKeys(merged, REGEN_VARIANTS_LIMIT);
}

const STRAIN_TARGETS_LIMIT = 45;

/** Lo que el atleta dijo de cada área del diagnóstico: por área gana la respuesta más reciente (a igual fecha, la local). */
function mergeDiagnosisChecks(remote?: AthleteProfile['diagnosisChecks'], local?: AthleteProfile['diagnosisChecks']): AthleteProfile['diagnosisChecks'] {
  const merged: NonNullable<AthleteProfile['diagnosisChecks']> = { ...(remote ?? {}) };
  for (const [key, check] of Object.entries(local ?? {}) as [DiagnosisAreaKey, DiagnosisCheck][]) {
    const other = merged[key];
    if (!other || check.date >= other.date) merged[key] = check;
  }
  return Object.keys(merged).length === 0 ? undefined : merged;
}

/** Objetivo de esfuerzo por dia: el definitivo (con check-in) gana al provisional; entre iguales, el local. */
function mergeStrainTargets(remote?: Record<string, StrainTarget>, local?: Record<string, StrainTarget>): Record<string, StrainTarget> | undefined {
  const merged: Record<string, StrainTarget> = { ...(remote ?? {}) };
  for (const [date, t] of Object.entries(local ?? {})) {
    const other = merged[date];
    const winner = other && !other.provisional && t.provisional ? other : t;
    // El previsto anotado no se pierde si la versión que gana no lo trae (otro dispositivo lo anotó).
    const planned = winner.planned ?? (winner === t ? other?.planned : t.planned);
    merged[date] = planned === undefined ? winner : { ...winner, planned };
  }
  return Object.keys(merged).length === 0 ? undefined : keepLatestKeys(merged, STRAIN_TARGETS_LIMIT);
}

/** Se queda con las `limit` claves mas recientes de un objeto cuyas claves empiezan por una fecha ISO. */
function keepLatestKeys<T>(obj: Record<string, T>, limit: number): Record<string, T> {
  const keys = Object.keys(obj).sort();
  return Object.fromEntries(keys.slice(-limit).map((k) => [k, obj[k]]));
}

/** Extras (comida fuera de las 5 comidas) por fecha: se unen por id dentro de cada día, no "gana el local" entero — dos dispositivos pueden añadir extras distintos el mismo día y no queremos perder ninguno. */
function mergeExtraFoods(
  remote: Record<string, ExtraFoodEntry[]> | undefined,
  local: Record<string, ExtraFoodEntry[]> | undefined,
  baseKeys?: string[],
): Record<string, ExtraFoodEntry[]> {
  const dates = new Set([...Object.keys(remote ?? {}), ...Object.keys(local ?? {})]);
  const merged: Record<string, ExtraFoodEntry[]> = {};
  for (const iso of dates) {
    merged[iso] = dropDeleted(
      mergeByKey(remote?.[iso], local?.[iso], (e) => e.id, (e) => String(Math.round(e.hour * 100)).padStart(6, '0'), NUTRITION_EXTRAS_PER_DAY_LIMIT),
      (e) => `${iso}|${e.id}`,
      baseKeys,
      remote?.[iso],
      local?.[iso],
    );
  }
  return keepLatestKeys(merged, NUTRITION_EXTRA_DAYS_LIMIT);
}

/**
 * Preferencias de nutricion: los alimentos propios se unen por id (gana el local si el mismo id cambió en los dos
 * sitios) y los extras del día por id dentro de cada fecha. Los campos de los menús antiguos no se arrastran.
 */
function mergeNutritionPrefs(remote: AthleteProfile['nutritionPrefs'], local: AthleteProfile['nutritionPrefs'], base?: SyncBase): AthleteProfile['nutritionPrefs'] {
  if (!remote && !local) return undefined;
  return {
    customFoods: dropDeleted(
      mergeByKey(remote?.customFoods, local?.customFoods, (f) => f.id, (f) => f.id, NUTRITION_CUSTOM_FOODS_LIMIT),
      (f) => f.id,
      base?.customFoods,
      remote?.customFoods,
      local?.customFoods,
    ),
    extraFoods: mergeExtraFoods(remote?.extraFoods, local?.extraFoods, base?.extraFoods),
    ...mergeMenuSwaps(remote?.menuSwaps, local?.menuSwaps),
  };
}

/** Los cambios del menú, uno por clave: gana el último hecho, en el dispositivo que sea. */
function mergeMenuSwaps(remote: Record<string, MenuSwap> | undefined, local: Record<string, MenuSwap> | undefined): { menuSwaps?: Record<string, MenuSwap> } {
  if (!remote && !local) return {};
  const merged: Record<string, MenuSwap> = { ...remote };
  for (const [key, swap] of Object.entries(local ?? {})) if (!merged[key] || swap.at >= merged[key].at) merged[key] = swap;
  return { menuSwaps: merged };
}

/** El registro de cambios de marcas de los dos dispositivos, unido. */
function mergePrLog(remote: AthleteProfile, local: AthleteProfile) {
  return mergeByKey(remote.prLog, local.prLog, (e) => `${e.date}|${e.key}|${e.kg}`, (e) => e.date, PR_LOG_LIMIT);
}

/** Une dos listas por una clave; en colision gana `pick` (por defecto, la de `b` = local). Ordena por `sortKey` y recorta a `limit` (los mas recientes). */
function mergeByKey<T>(
  a: T[] | undefined,
  b: T[] | undefined,
  keyOf: (x: T) => string,
  sortKey: (x: T) => string,
  limit: number,
  pick: (remote: T, local: T) => T = (_remote, local) => local,
): T[] {
  const map = new Map<string, T>();
  for (const x of a ?? []) map.set(keyOf(x), x);
  for (const x of b ?? []) {
    const k = keyOf(x);
    const prev = map.get(k);
    map.set(k, prev ? pick(prev, x) : x);
  }
  return [...map.values()].sort((x, y) => sortKey(x).localeCompare(sortKey(y))).slice(-limit);
}

/** Union de sets de strings, ordenada y recortada. */
function mergeStringSet(a: string[] | undefined, b: string[] | undefined, limit: number): string[] {
  return [...new Set([...(a ?? []), ...(b ?? [])])].sort().slice(-limit);
}

/** En una entrada de historial de un mismo dia, gana la que trae mas informacion (testLoadKg / wodResult rellenados despues). */
function pickRicherHistory(remote: SessionHistoryEntry, local: SessionHistoryEntry): SessionHistoryEntry {
  const score = (e: SessionHistoryEntry) =>
    (e.testLoadKg != null ? 1 : 0) + (e.wodResult != null ? 1 : 0) + (e.wodResult2 != null ? 1 : 0) + (e.wodMovementIds != null ? 1 : 0) + (e.wodScaling?.length ? 1 : 0);
  return score(local) >= score(remote) ? local : remote;
}

export function mergeHistory(
  remote: SessionHistoryEntry[] | undefined,
  local: SessionHistoryEntry[] | undefined,
  base?: SyncBase,
): SessionHistoryEntry[] {
  return dropDeleted(mergeByKey(remote, local, (e) => e.date, (e) => e.date, HISTORY_LIMIT, pickRicherHistory), (e) => e.date, base?.history, remote, local);
}

/** La rampa de vuelta: gana el local salvo que se haya borrado (aqui o en el otro dispositivo) desde la ultima sincronizacion. */
function mergeRamp(remote: AthleteProfile, local: AthleteProfile, localIsFresh: boolean, base?: SyncBase): AthleteProfile['intensityRamp'] {
  const rr = remote.intensityRamp;
  const lr = local.intensityRamp;
  const baseStart = base?.rampStart ?? null;
  if (!localIsFresh && baseStart) {
    if (!lr && (!rr || rr.startDate === baseStart)) return undefined;
    if (!rr && lr && lr.startDate === baseStart) return undefined;
  }
  return (localIsFresh ? rr : lr) ?? rr;
}

/** Fecha ISO local de "hoy" — mismo formato que `toLocalIsoDate` del motor, calculado aqui sin importar `engine/` (esta capa de datos se mantiene independiente). */
function localTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Recorta un mapa por fecha ISO a las `limit` claves mas CERCANAS a hoy (para adelante y para
 * atras), no las alfabeticamente mas recientes. Bug real: WeekStrip cachea dias futuros lejanos al
 * previsualizarlos: con 21+ de esos, "hoy" quedaba como la fecha mas "antigua" en orden de texto
 * (por detras de un monton de fechas futuras) y se recortaba — la sesion de hoy, ya entrenada,
 * desaparecia de la cache tras sincronizar. Hoy nunca se recorta, pase lo que pase con el cupo.
 */
function pruneByProximityToToday<T>(map: Record<string, T>, limit: number): Record<string, T> {
  const dates = Object.keys(map);
  if (dates.length <= limit) return map;
  const today = localTodayIso();
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  const distance = (d: string) => Math.abs(new Date(`${d}T00:00:00`).getTime() - todayMs);
  const kept = new Set([...dates].sort((a, b) => distance(a) - distance(b)).slice(0, limit));
  kept.add(today);
  const out: Record<string, T> = {};
  for (const d of dates) if (kept.has(d)) out[d] = map[d];
  return out;
}

/** Hubo entreno real ese dia: series de fuerza/oly registradas, o una sesion ya cerrada (RPE + duracion) en el historial. */
function hasRealActivity(workLog: WorkSetEntry[] | undefined, history: SessionHistoryEntry[] | undefined, date: string): boolean {
  if ((workLog ?? []).some((e) => e.date === date && e.kg > 0)) return true;
  return (history ?? []).some((e) => e.date === date);
}

function withoutDeleted(remote: SessionHistoryEntry[] | undefined, local: SessionHistoryEntry[] | undefined, base: SyncBase | undefined): SessionHistoryEntry[] | undefined {
  const known = new Set(base?.history ?? []);
  const here = new Set((local ?? []).map((h) => h.date));
  return remote?.filter((h) => here.has(h.date) || !known.has(h.date));
}

function mergeSessionCache(
  remote: Record<string, DailySession> | undefined,
  local: Record<string, DailySession> | undefined,
  remoteWorkLog: WorkSetEntry[] | undefined,
  localWorkLog: WorkSetEntry[] | undefined,
  remoteHistory: SessionHistoryEntry[] | undefined,
  localHistory: SessionHistoryEntry[] | undefined,
): Record<string, DailySession> {
  const out: Record<string, DailySession> = { ...(remote ?? {}) };
  for (const [date, localS] of Object.entries(local ?? {})) {
    const remoteS = out[date];
    if (!remoteS) {
      out[date] = localS;
      continue;
    }
    // La sesion propia, elegida o corregida a mano por el atleta gana a la generada sin tocar.
    const isChosen = (s: DailySession) => s.source === 'custom' || Boolean(s.swapLabel) || Boolean(s.editedByAthlete);
    if (isChosen(localS) && !isChosen(remoteS)) {
      out[date] = localS;
      continue;
    }
    if (isChosen(remoteS) && !isChosen(localS)) {
      out[date] = remoteS;
      continue;
    }
    // Empate de "elegida a mano": gana el lado contra el que ya hay entreno real registrado ese dia
    // -- esa es la sesion que el atleta de verdad siguio, no la que resulte llegar la ultima al push
    // (bug real: un segundo dispositivo con una cache vieja de "hoy" pisaba la sesion recien
    // entrenada al sincronizar mas tarde, porque el genVersion de ambas builds era el mismo).
    const localHasWork = hasRealActivity(localWorkLog, localHistory, date);
    const remoteHasWork = hasRealActivity(remoteWorkLog, remoteHistory, date);
    if (localHasWork && !remoteHasWork) {
      out[date] = localS;
      continue;
    }
    if (remoteHasWork && !localHasWork) {
      out[date] = remoteS;
      continue;
    }
    out[date] = (localS.genVersion ?? 0) >= (remoteS.genVersion ?? 0) ? localS : remoteS;
  }
  return pruneByProximityToToday(out, SESSION_CACHE_LIMIT);
}

/** Los ajustes del skill son del último que sincroniza, pero los días marcados como no hechos y los resultados se juntan: se pueden marcar en cualquier aparato. */
function mergeSkillFocus(base: AthleteProfile['skillFocus'], a: AthleteProfile['skillFocus'], b: AthleteProfile['skillFocus']): AthleteProfile['skillFocus'] {
  if (!a?.missed && !b?.missed && !a?.results && !b?.results) return base;
  const union = (key: 'mu' | 'hsw') => [...new Set([...(a?.missed?.[key] ?? []), ...(b?.missed?.[key] ?? [])])].sort();
  // Un día con resultado en los dos aparatos se queda con el del último que sincroniza (b, el local).
  const keys = [...new Set([...Object.keys(a?.results ?? {}), ...Object.keys(b?.results ?? {})])];
  const results: Record<string, { date: string; outcome: 'limpio' | 'justo' | 'no' }[]> = {};
  for (const key of keys) {
    const byDate = new Map<string, { date: string; outcome: 'limpio' | 'justo' | 'no' }>();
    for (const r of [...(a?.results?.[key] ?? []), ...(b?.results?.[key] ?? [])]) byDate.set(r.date, r);
    results[key] = [...byDate.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([, r]) => r);
  }
  return { ...base, missed: { mu: union('mu'), hsw: union('hsw') }, results };
}

/**
 * `remoteHistory`/`localHistory`: el historial vive fuera de `AthleteProfile` (se sincroniza aparte,
 * ver `mergeHistory` en remoteSync.ts) pero `mergeSessionCache` necesita saber si un dia ya tiene
 * entreno real registrado — se pasan aqui solo para esa comprobacion, no se devuelven.
 */
export function mergeProfile(
  remote: AthleteProfile,
  local: AthleteProfile,
  remoteHistory?: SessionHistoryEntry[],
  localHistory?: SessionHistoryEntry[],
  base?: SyncBase,
): AthleteProfile {
  // Un dispositivo recien instalado (o con el almacenamiento local vaciado) arranca en
  // `DEFAULT_PROFILE` — sin `onboardedAt` local. Si esos valores de fabrica (PRs base, 4
  // dias/semana...) "ganan por ser el local" en la primera sincronizacion de ese dispositivo,
  // pisan en silencio los datos reales del atleta que ya vivian en remoto. Bug real detectado: tras
  // reinstalar la app, "6 dias/semana" volvio a "4" (el valor de DEFAULT_PROFILE) porque local
  // ganaba sin condicion. Con el local sin onboarding, esos campos ceden a remoto.
  const localIsFresh = !local.onboardedAt;
  return {
    // Base = remoto, para que un campo NUEVO que aun no contemple esta funcion no se pierda al subir.
    ...remote,
    // --- config: gana el local, salvo que el local sea un perfil recien instalado sin configurar ---
    // Las marcas (1RM) no son «del último que sincroniza»: gana el cambio más reciente de cada una (ver `prSync.ts`).
    ...mergePrs(remote, local, mergePrLog(remote, local), localIsFresh),
    trainingDaysPerWeek: localIsFresh ? remote.trainingDaysPerWeek : local.trainingDaysPerWeek,
    strengthSplit: (localIsFresh ? remote.strengthSplit : local.strengthSplit) ?? remote.strengthSplit,
    wodSources: (localIsFresh ? remote.wodSources : local.wodSources) ?? remote.wodSources,
    wodEffortMode: (localIsFresh ? remote.wodEffortMode : local.wodEffortMode) ?? remote.wodEffortMode,
    skillFocus: mergeSkillFocus((localIsFresh ? remote.skillFocus : local.skillFocus) ?? remote.skillFocus, remote.skillFocus, local.skillFocus),
    birthYear: (localIsFresh ? remote.birthYear : local.birthYear) ?? remote.birthYear,
    // Tests programados: el interruptor es config (gana el local); los lunes aplazados se unen.
    testPlan:
      remote.testPlan || local.testPlan
        ? {
            enabled: (localIsFresh ? remote.testPlan?.enabled : local.testPlan?.enabled) ?? remote.testPlan?.enabled,
            skipped: mergeStringSet(remote.testPlan?.skipped, local.testPlan?.skipped, 30),
          }
        : undefined,
    onboardedAt: local.onboardedAt ?? remote.onboardedAt,
    intensityRamp: mergeRamp(remote, local, localIsFresh, base),

    // --- estructuras con id: union, gana el local en misma id; lo borrado desde la ultima sincronizacion no vuelve ---
    macrocycles: dropDeleted(mergeByKey(remote.macrocycles, local.macrocycles, (m) => m.id, (m) => m.startDate, 999), (m) => m.id, base?.macrocycles, remote.macrocycles, local.macrocycles),
    goals: dropDeleted(mergeByKey(remote.goals, local.goals, (g) => g.id, (g) => g.createdAt ?? '', 999), (g) => g.id, base?.goals, remote.goals, local.goals),
    strengthPrograms: mergeCompanionProgress(
      dropDeleted(
        mergeByKey(remote.strengthPrograms, local.strengthPrograms, (p) => p.id, (p) => p.startDate, 999),
        (p) => p.id,
        base?.strengthPrograms,
        remote.strengthPrograms,
        local.strengthPrograms,
      ),
      remote.strengthPrograms,
      local.strengthPrograms,
    ),
    // Sesiones hechas o saltadas de los programas que conviven con el macro: un log, union por id (programa|sesión).
    companionLog:
      remote.companionLog || local.companionLog ? mergeByKey(remote.companionLog, local.companionLog, (e) => e.id, (e) => e.date, 500) : undefined,
    // Entrenos añadidos a mano: union por id (gana el local); lo borrado desde la ultima sincronizacion no vuelve.
    workouts:
      remote.workouts || local.workouts
        ? dropDeleted(mergeByKey(remote.workouts, local.workouts, (w) => w.id, (w) => `${w.date}|${w.time}`, WORKOUTS_LIMIT), (w) => w.id, base?.workouts, remote.workouts, local.workouts)
        : undefined,
    // La respuesta de la noche: una por fecha, gana la local (es la que acabas de dar).
    nightLog: remote.nightLog || local.nightLog ? mergeByKey(remote.nightLog, local.nightLog, (e) => e.date, (e) => e.date, NIGHT_LOG_LIMIT) : undefined,
    // Los complejos propios se unen por id (gana el local si el mismo id cambió en los dos sitios); lo borrado no vuelve. Favoritos y
    // ocultos son preferencias: gana el local si las ha tocado en este dispositivo.
    customComplexes: dropDeleted(
      mergeByKey(remote.customComplexes, local.customComplexes, (c) => c.id, (c) => c.id, 999),
      (c) => c.id,
      base?.customComplexes,
      remote.customComplexes,
      local.customComplexes,
    ),
    complexPrefs: local.complexPrefs ?? remote.complexPrefs,
    diagnosisChecks: mergeDiagnosisChecks(remote.diagnosisChecks, local.diagnosisChecks),
    emphasisPlan: local.emphasisPlan ?? remote.emphasisPlan,
    // Resultados de fuerza por sesion: union por fecha y movimiento (gana el local); deshacer una sesion borra los suyos y no vuelven.
    progressionLog:
      remote.progressionLog || local.progressionLog
        ? dropDeleted(mergeByKey(remote.progressionLog, local.progressionLog, feedbackKey, (e) => e.date, PROGRESSION_LOG_LIMIT), feedbackKey, base?.progressionLog, remote.progressionLog, local.progressionLog)
        : undefined,
    // Ajustes aceptados de la progresion: por campo, gana el local.
    progressionSettings: remote.progressionSettings || local.progressionSettings ? { ...(remote.progressionSettings ?? {}), ...(local.progressionSettings ?? {}) } : undefined,
    // Dureza pedida por día: union por fecha, gana el local en la misma fecha (el 0 de «volver a normal» también gana), solo las recientes.
    hardnessLog: remote.hardnessLog || local.hardnessLog ? mergeByKey(remote.hardnessLog, local.hardnessLog, (e) => e.date, (e) => e.date, 120) : undefined,
    hardness: remote.hardness || local.hardness ? pruneByProximityToToday({ ...(remote.hardness ?? {}), ...(local.hardness ?? {}) }, 60) : undefined,
    dayChoice: remote.dayChoice || local.dayChoice ? pruneByProximityToToday({ ...(remote.dayChoice ?? {}), ...(local.dayChoice ?? {}) }, 60) : undefined,
    // Un aviso de dolor con `clearedDate` = "el atleta lo quito"; esa version gana sobre la que aun lo tiene activo.
    painFlags: mergeByKey(
      remote.painFlags,
      local.painFlags,
      (f) => f.id,
      (f) => f.createdDate,
      999,
      (r, l) => (l.clearedDate ? l : r.clearedDate ? r : l),
    ),
    reviewedMacroWeeks: mergeStringSet(remote.reviewedMacroWeeks, local.reviewedMacroWeeks, 999),
    // Movilidad: las rutinas y las valoraciones son logs (union por clave; una rutina borrada no vuelve); las zonas prioritarias son config (gana el local).
    mobilityLog:
      remote.mobilityLog || local.mobilityLog
        ? dropDeleted(mergeByKey(remote.mobilityLog, local.mobilityLog, (e) => e.id, (e) => e.date, 200), (e) => e.id, base?.mobilityLog, remote.mobilityLog, local.mobilityLog)
        : undefined,
    mobilityRatings:
      remote.mobilityRatings || local.mobilityRatings ? mergeByKey(remote.mobilityRatings, local.mobilityRatings, (r) => `${r.date}|${r.zone}`, (r) => r.date, 200) : undefined,
    mobilityFocus: local.mobilityFocus ?? remote.mobilityFocus,
    // Lo que Rex recuerda: union por id (gana el local); lo olvidado desde la ultima sincronizacion no vuelve. Un recuerdo de tiempo por dia: gana el mas reciente.
    rexNotes:
      remote.rexNotes || local.rexNotes
        ? mergeRexNotes(dropDeleted(mergeByKey(remote.rexNotes, local.rexNotes, (n) => n.id, (n) => n.createdAt, 60), (n) => n.id, base?.rexNotes, remote.rexNotes, local.rexNotes))
        : undefined,

    // --- logs: union por clave ---
    workLog: dropDeleted(
      mergeByKey(remote.workLog, local.workLog, workKey, (e) => e.date, WORK_LOG_LIMIT),
      workKey,
      base?.workLog,
      remote.workLog,
      local.workLog,
    ),
    bodyweightLog: mergeByKey(remote.bodyweightLog, local.bodyweightLog, (e) => e.date, (e) => e.date, BODYWEIGHT_LOG_LIMIT),
    // Cintura: una medida por fecha (gana la local); no se borra, se corrige el mismo día.
    waistLog: remote.waistLog || local.waistLog ? mergeByKey(remote.waistLog, local.waistLog, (e) => e.date, (e) => e.date, BODYWEIGHT_LOG_LIMIT) : undefined,
    readinessLog: mergeByKey(remote.readinessLog, local.readinessLog, (e) => e.date, (e) => e.date, READINESS_LOG_LIMIT),
    hrvHistory: mergeByKey(remote.hrvHistory, local.hrvHistory, (e) => e.date, (e) => e.date, READINESS_LOG_LIMIT),
    setFeedbackLog: dropDeleted(
      mergeByKey(
        remote.setFeedbackLog,
        local.setFeedbackLog,
        feedbackKey,
        (e) => e.date,
        SET_FEEDBACK_LOG_LIMIT,
        (r, l) => (l.estimated1rm != null || l.actualKg != null ? l : r.estimated1rm != null || r.actualKg != null ? r : l),
      ),
      feedbackKey,
      base?.setFeedbackLog,
      remote.setFeedbackLog,
      local.setFeedbackLog,
    ),
    prLog: mergePrLog(remote, local),
    trainingDatesLog: mergeStringSet(remote.trainingDatesLog, local.trainingDatesLog, TRAINING_DATES_LOG_LIMIT),
    // Registro del WOD: una línea por fecha, gana la local (es lo que acabas de anotar).
    wodLog: mergeByKey(remote.wodLog, local.wodLog, (e) => e.date, (e) => e.date, 400),
    // Parciales del WOD (modo fantasma): una entrada por fecha y parte, gana la local.
    wodHeartLog: remote.wodHeartLog || local.wodHeartLog ? mergeHeartLog(remote.wodHeartLog, local.wodHeartLog) : undefined,
    wodGhosts: mergeByKey(remote.wodGhosts, local.wodGhosts, (e) => `${e.date}|${e.part}`, (e) => e.date, 120),
    // Resultados de WOD para «Tu nivel»: uno por fecha y parte, gana el local.
    levelLog: remote.levelLog || local.levelLog ? mergeByKey(remote.levelLog, local.levelLog, (e) => `${e.date}|${e.part}`, (e) => e.date, 400) : undefined,
    // Resúmenes por día del calendario: uno por fecha (gana el local); los de un día borrado no vuelven.
    dayLog:
      remote.dayLog || local.dayLog
        ? dropDeleted(mergeByKey(remote.dayLog, local.dayLog, (d) => d.date, (d) => d.date, DAY_LOG_LIMIT), (d) => d.date, base?.dayLog, remote.dayLog, local.dayLog)
        : undefined,
    // Resúmenes de fuerza del Escáner: uno por fecha y movimiento (gana el local); los de un día borrado no vuelven.
    liftArchive:
      remote.liftArchive || local.liftArchive
        ? dropDeleted(mergeByKey(remote.liftArchive, local.liftArchive, liftFactKey, (f) => f.date, LIFT_ARCHIVE_LIMIT), liftFactKey, base?.liftArchive, remote.liftArchive, local.liftArchive)
        : undefined,
    // Fichas de WOD del Escáner: una por fecha y parte (gana la local); las de un día borrado no vuelven.
    wodArchive:
      remote.wodArchive || local.wodArchive
        ? dropDeleted(mergeByKey(remote.wodArchive, local.wodArchive, wodFactKey, (f) => f.date, WOD_ARCHIVE_LIMIT), wodFactKey, base?.wodArchive, remote.wodArchive, local.wodArchive)
        : undefined,
    // Tests de nivel: uno por fecha y test (gana el local); lo quitado desde la ultima sincronizacion no vuelve.
    levelTests:
      remote.levelTests || local.levelTests
        ? dropDeleted(mergeByKey(remote.levelTests, local.levelTests, testKey, (e) => e.date, 200), testKey, base?.levelTests, remote.levelTests, local.levelTests)
        : undefined,
    // Escalados de «Tu nivel»: uno por fecha y parte, gana el local.
    levelScaledLog:
      remote.levelScaledLog || local.levelScaledLog ? mergeByKey(remote.levelScaledLog, local.levelScaledLog, (e) => `${e.date}|${e.part}`, (e) => e.date, 400) : undefined,
    // Descansos elegidos: union, pero quitar la marca ("Deshacer") debe sobrevivir a la sincronizacion como cualquier borrado.
    restDates: dropDeleted(mergeStringSet(remote.restDates, local.restDates, REST_DATES_LIMIT), (d) => d, base?.restDates, remote.restDates, local.restDates),
    // Un registro que has borrado aquí ya no cuenta como «entreno real» del otro lado: si no, su copia de la sesión volvería a ganar.
    sessionCache: mergeSessionCache(remote.sessionCache, local.sessionCache, remote.workLog, local.workLog, withoutDeleted(remoteHistory, localHistory, base), localHistory),
    // Union por fecha, gana el local en la misma fecha (es una decision de planificacion deliberada,
    // igual criterio que el resto de campos "de config") — recortado igual que sessionCache.
    nutritionPrefs: mergeNutritionPrefs(remote.nutritionPrefs, local.nutritionPrefs, base),
    // Veces regenerado cada dia: la mayor de las dos (regenerar en cualquier dispositivo gana), solo las fechas recientes.
    regenVariants: mergeRegenVariants(remote.regenVariants, local.regenVariants),
    weeklyLocks: pruneByProximityToToday({ ...(remote.weeklyLocks ?? {}), ...(local.weeklyLocks ?? {}) }, WEEKLY_LOCKS_LIMIT),
    strainTargets: mergeStrainTargets(remote.strainTargets, local.strainTargets),
  };
}
