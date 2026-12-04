import { athleteRepository } from '../data/athlete/athleteRepository';
import type { AthleteProfile, WodHeartRecord } from '../data/athlete/types';
import { toLocalIsoDate } from '../engine/periodization';
import { CURVE_SLOTS, hasCurve, isFullCurve, lastSlot, readingAt } from '../engine/heartRecovery';
import { addSample, heartReference, mergeHeartLog, MIN_SECONDS, recordKey, summarizeWod } from '../engine/wodHeart';
import { heartRate, type HrSnapshot } from './heartRateMonitor';

/**
 * Guarda el pulso mientras corre el cronómetro del WOD (ver `engine/wodHeart.ts`). Cada pocos segundos deja un borrador en el dispositivo (si la
 * app se cierra, se recupera al volver) y, al parar, lo guarda en el perfil y mide durante un minuto cuánto baja. Sin pulsera no hace nada.
 */

const DRAFT_KEY = 'train-better:wod-heart-draft';
const DRAFT_EVERY_MS = 5000;
/** La bajada se mide con la primera lectura pasado el minuto; más tarde de este margen ya no vale. */
export const RECOVERY_MS = 60_000;
const RECOVERY_MARGIN_MS = 10_000;
/** Tras parar se sigue midiendo la curva de bajada: 5 minutos, una lectura cada 5 s. La lectura del final vale hasta este margen después. */
export const CURVE_MS = 300_000;
const CURVE_MARGIN_MS = 8_000;
const SLOT_MS = 5000;
/** Para saber desde dónde baja: las últimas lecturas, si son de hace nada. */
const AT_STOP_READINGS = 5;
const AT_STOP_FRESH_MS = 5000;

interface Run {
  date: string;
  startedAt: number;
  /** Milisegundos con el cronómetro en marcha, sin contar el tramo abierto. */
  activeMs: number;
  /** Desde cuándo corre el tramo abierto; null en pausa. */
  since: number | null;
  samples: number[];
  /** De qué entreno es (ver `WodHeartRecord.label`). */
  label?: string;
}

export interface WodHeartState {
  /** El último cronómetro guardado desde que se abrió la app. */
  record: WodHeartRecord | null;
  running: boolean;
  /** Hasta cuándo se está midiendo la bajada de pulso; null si no se mide. */
  recoveryUntil: number | null;
  /** Hasta cuándo se está midiendo la curva de los 5 minutos; null si no se mide. */
  curveUntil: number | null;
  /** De qué registro es la curva que se está midiendo (`recordKey`). */
  curveKey: string | null;
  /** Lo que hay que contar de la curva: cómo acabó o por qué no empezó. Null si no hay nada. */
  curveNote: CurveNote | null;
}

/** `saved`: salió entera. `partial`: se guardó hasta el segundo `sec`. `empty`: no llegó nada tras parar. `no-start`: al parar no llegaba pulso. */
export type CurveNote = { kind: 'saved' } | { kind: 'partial'; sec: number } | { kind: 'empty' } | { kind: 'no-start' };

export interface WodHeartEnv {
  monitor: { subscribe: (fn: () => void) => () => void; snapshot: () => Pick<HrSnapshot, 'status' | 'bpm' | 'session'> };
  now: () => number;
  today: () => string;
  profile: () => AthleteProfile;
  save: (record: WodHeartRecord) => void;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

export function createWodHeartRecorder(env: WodHeartEnv) {
  const listeners = new Set<() => void>();
  let state: WodHeartState = { record: null, running: false, recoveryUntil: null, curveUntil: null, curveKey: null, curveNote: null };
  let run: Run | null = null;
  let watch: { record: WodHeartRecord; stoppedAt: number; from: number } | null = null;
  /** La curva que se va midiendo tras parar: una lectura por cada 5 s desde el instante de parar (0 = sin lectura). */
  let curve: { record: WodHeartRecord; stoppedAt: number; samples: number[]; minute: number } | null = null;
  let recent: { bpm: number; at: number }[] = [];
  let seenAt: number | null = null;
  let draftAt = 0;

  const set = (patch: Partial<WodHeartState>) => {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  };
  const activeMs = (r: Run) => r.activeMs + (r.since === null ? 0 : env.now() - r.since);
  const dropDraft = () => {
    try {
      env.storage?.removeItem(DRAFT_KEY);
    } catch {
      /* sin almacenamiento no hay borrador */
    }
  };
  function writeDraft() {
    if (!run) return;
    draftAt = env.now();
    try {
      env.storage?.setItem(DRAFT_KEY, JSON.stringify({ ...run, activeMs: activeMs(run), since: null }));
    } catch {
      /* sin sitio: se guardará al parar */
    }
  }
  const build = (r: Run) => {
    const profile = env.profile();
    // El máximo de referencia sale de los demás WOD: este todavía se está contando.
    const others = (profile.wodHeartLog ?? []).filter((x) => recordKey(x) !== recordKey(r));
    const stored = (profile.wodHeartLog ?? []).find((x) => recordKey(x) === recordKey(r));
    // Un registro que borraste no vuelve; y el nombre que le hayas puesto manda sobre el del cronómetro.
    if (stored?.deleted) return null;
    const record = summarizeWod(r, Math.floor(activeMs(r) / 1000), heartReference({ ...profile, wodHeartLog: others }, r.date), env.now());
    const label = stored?.label ?? r.label;
    return record && label ? { ...record, label } : record;
  };
  function commit(record: WodHeartRecord) {
    env.save(record);
    set({ record });
  }
  function endWatch() {
    watch = null;
    if (state.recoveryUntil !== null) set({ recoveryUntil: null });
  }
  /** La versión más reciente de un registro (por si se le cambió el nombre mientras se medía). */
  const latest = (record: WodHeartRecord) => (env.profile().wodHeartLog ?? []).find((x) => recordKey(x) === recordKey(record)) ?? record;
  /** Guarda en el registro lo medido de la curva hasta ahora (si ya dice algo): así no se pierde aunque la app se cierre a medias. */
  function saveCurve() {
    if (!curve || !hasCurve(curve.samples)) return;
    const stored = latest(curve.record);
    if (stored.deleted) return;
    // Si la cifra de 1 minuto no se pudo tomar a su hora (un corte justo entonces), sale de la curva.
    const atMinute = lastSlot(curve.samples) >= 11 ? readingAt(curve.samples, 60) : null;
    const drop = atMinute === null ? 0 : curve.samples[0] - atMinute;
    commit({ ...stored, ...(stored.recovery === undefined && drop > 0 ? { recovery: drop } : {}), after: [...curve.samples], updatedAt: env.now() });
  }
  /**
   * Acaba la medición de la curva y guarda lo que haya. `completed`: se cumplieron los 5 minutos (y entonces se cuenta cómo salió); si la
   * corta el atleta o arranca otro reloj, no hay nada que contar.
   */
  function finishCurve(completed: boolean) {
    const c = curve;
    if (!c) return;
    saveCurve();
    curve = null;
    const note: CurveNote = isFullCurve(c.samples) ? { kind: 'saved' } : hasCurve(c.samples) ? { kind: 'partial', sec: lastSlot(c.samples) * (SLOT_MS / 1000) } : { kind: 'empty' };
    set({ curveUntil: null, curveKey: null, ...(completed && !latest(c.record).deleted ? { curveNote: note } : {}) });
  }

  env.monitor.subscribe(() => {
    const { status, bpm, session } = env.monitor.snapshot();
    if (watch && (status !== 'connected' || env.now() - watch.stoppedAt > RECOVERY_MS + RECOVERY_MARGIN_MS)) endWatch();
    const at = session.lastAt;
    const fresh = status === 'connected' && bpm !== null && at !== null && at !== seenAt;
    if (curve) {
      const elapsed = env.now() - curve.stoppedAt;
      if (elapsed >= CURVE_MS) {
        // Pasados los 5 minutos: la lectura de ahora, si es de justo después, cierra la curva.
        if (fresh && elapsed <= CURVE_MS + CURVE_MARGIN_MS) curve.samples[CURVE_SLOTS - 1] = bpm;
        finishCurve(true);
      } else if (fresh) {
        const slot = Math.round(elapsed / SLOT_MS);
        if (slot > 0) curve.samples[slot] = bpm;
        // Cada minuto cumplido se guarda lo que va.
        const minute = Math.floor(elapsed / 60_000);
        if (minute > curve.minute) {
          curve.minute = minute;
          saveCurve();
        }
      }
    }
    if (!fresh) return;
    seenAt = at;
    if (run && run.since !== null) {
      addSample(run.samples, Math.floor(activeMs(run) / 1000), bpm);
      recent = [...recent, { bpm, at: env.now() }].slice(-AT_STOP_READINGS);
      if (env.now() - draftAt >= DRAFT_EVERY_MS) writeDraft();
    } else if (watch && env.now() - watch.stoppedAt >= RECOVERY_MS) {
      const drop = watch.from - bpm;
      if (drop > 0) commit({ ...latest(watch.record), recovery: drop, updatedAt: env.now() });
      endWatch();
    }
  });

  function stop() {
    if (!run || run.since === null) return;
    run.activeMs = activeMs(run);
    run.since = null;
    const record = build(run);
    if (record) {
      commit(record);
      dropDraft();
      const fresh = recent.filter((r) => env.now() - r.at <= AT_STOP_FRESH_MS);
      if (fresh.length > 0) {
        const from = Math.round(fresh.reduce((sum, r) => sum + r.bpm, 0) / fresh.length);
        watch = { record, stoppedAt: env.now(), from };
        curve = { record, stoppedAt: env.now(), samples: Array.from({ length: CURVE_SLOTS }, (_, i) => (i === 0 ? from : 0)), minute: 0 };
        set({ recoveryUntil: env.now() + RECOVERY_MS, curveUntil: env.now() + CURVE_MS, curveKey: recordKey(record) });
      } else set({ curveNote: { kind: 'no-start' } });
    } else {
      writeDraft();
      // Con la pulsera puesta y más de un minuto de reloj sin una sola lectura: hay que decirlo, no callar.
      if (run.activeMs >= MIN_SECONDS * 1000 && !run.samples.some((bpm) => bpm > 0) && env.monitor.snapshot().status !== 'idle') set({ curveNote: { kind: 'no-start' } });
    }
    set({ running: false });
  }

  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    snapshot: () => state,
    /** El cronómetro que se está grabando (o recién parado): con él se casan los parciales del WOD con su pulso. Null sin ninguno. */
    runMark: () => (run ? { startedAt: run.startedAt, activeSec: activeMs(run) / 1000 } : null),
    /** El cronómetro del WOD arranca, sigue o se para. */
    setRunning(running: boolean, label?: string) {
      if (!running) return stop();
      if (run && run.since !== null) return;
      endWatch();
      // Otro tramo o WOD: la medición de la bajada de antes se deja, guardando lo que llevara.
      finishCurve(false);
      recent = [];
      if (run) run.since = env.now();
      else run = { date: env.today(), startedAt: env.now(), activeMs: 0, since: env.now(), samples: [], ...(label ? { label } : {}) };
      draftAt = env.now();
      set({ running: true, curveNote: null });
    },
    /** El cronómetro se reinicia o se cierra: lo siguiente es otro WOD (la bajada de pulso se sigue midiendo). */
    finish() {
      stop();
      run = null;
      dropDraft();
    },
    /** «Terminar ya»: se deja de medir la bajada y se queda lo medido hasta ahí. */
    stopMeasuring() {
      endWatch();
      finishCurve(false);
    },
    /** Pasados los 5 minutos (y el margen de la última lectura), cierra la curva aunque no llegue otra: la pulsera puede haber callado. */
    tick() {
      if (curve && env.now() - curve.stoppedAt >= CURVE_MS + CURVE_MARGIN_MS) finishCurve(true);
    },
    /** Se cierra el aviso de cómo acabó la medición. */
    dismissCurveNote() {
      if (state.curveNote !== null) set({ curveNote: null });
    },
    /** La app se oculta o se va a cerrar: se deja el borrador al día y guardado lo que vaya de la curva. */
    persist() {
      if (run && run.since !== null) writeDraft();
      saveCurve();
    },
    /** Recupera lo que quedó a medias porque la app se cerró con el cronómetro en marcha. */
    recover() {
      if (run) return;
      let draft: Run | null = null;
      try {
        draft = JSON.parse(env.storage?.getItem(DRAFT_KEY) ?? 'null') as Run | null;
      } catch {
        draft = null;
      }
      dropDraft();
      if (!draft || !Array.isArray(draft.samples)) return;
      const record = build(draft);
      if (record) commit(record);
    },
    /** Se cierra la sesión de usuario: lo que quedara a medias no es de quien entre después. */
    discard() {
      run = null;
      watch = null;
      curve = null;
      dropDraft();
      set({ record: null, running: false, recoveryUntil: null, curveUntil: null, curveKey: null, curveNote: null });
    },
  };
}

/** Guarda (o cambia) un registro de pulso en el perfil sin perder los demás. */
export function saveWodHeart(record: WodHeartRecord): void {
  const profile = athleteRepository.getProfile();
  athleteRepository.saveProfile({ ...profile, wodHeartLog: mergeHeartLog(profile.wodHeartLog, [record]) });
}

export const wodHeart = createWodHeartRecorder({
  monitor: heartRate,
  now: () => Date.now(),
  today: () => toLocalIsoDate(new Date()),
  profile: () => athleteRepository.getProfile(),
  save: saveWodHeart,
  storage: typeof localStorage === 'undefined' ? null : localStorage,
});

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') wodHeart.persist();
  });
  window.addEventListener('pagehide', () => wodHeart.persist());
}
