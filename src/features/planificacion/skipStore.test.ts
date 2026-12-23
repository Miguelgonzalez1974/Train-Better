import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailySession } from '../../data/athlete/types';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
});

const { athleteRepository: repo } = await import('../../data/athlete/athleteRepository');
const { isLegacyOther, movePlanFor, removeLegacyOther, restoreSkipped, skipToday } = await import('./skipStore');
const { resetUpcomingSessions } = await import('../../lib/sessionCacheReset');
const { refreshTodaySession } = await import('../dashboard/todaySession');
const { makeProfile } = await import('../../engine/__fixtures');
const { generateSessionForDate } = await import('../../engine/generateSession');
const { isRestMarked } = await import('../../engine/restDays');
const { addDaysIso } = await import('../../engine/periodization');
const { buildWeekDays } = await import('./weekDays');

const TODAY = '2026-03-03'; // martes, dentro del macro de prueba
const TOMORROW = addDaysIso(TODAY, 1);
const profile = () => makeProfile({ trainingDaysPerWeek: 5 });
const gen = (iso: string) => generateSessionForDate(profile(), [], new Date(`${iso}T00:00:00`), profile().goals);
const cached = (iso: string) => repo.getCachedSession(iso);
const sig = (s: DailySession | null | undefined) => s?.blocks.map((b) => b.movementId).join(',');

describe('«No voy a hacerla»', () => {
  let planned: DailySession;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    store.clear();
    repo.saveProfile(profile());
    planned = gen(TODAY);
    repo.saveCachedSession(planned);
  });
  afterEach(() => void vi.useRealTimers());

  it('sin hacer: el día queda sin sesión, sin descanso marcado, y no se rehace solo', () => {
    expect(skipToday(TODAY, planned, false)).toEqual({ moved: false });
    expect(cached(TODAY)).toMatchObject({ isRestDay: true, blocks: [], pinned: true, skipped: { moved: false } });
    expect(isRestMarked(repo.getProfile().restDates, TODAY)).toBe(false);
    resetUpcomingSessions(TODAY);
    refreshTodaySession(repo.getProfile(), [], TODAY);
    expect(cached(TODAY)?.skipped).toBeDefined();
  });

  it('recuperarla la devuelve tal cual', () => {
    skipToday(TODAY, planned, false);
    expect(restoreSkipped(TODAY)).toBe(true);
    expect(cached(TODAY)?.skipped).toBeUndefined();
    expect(sig(cached(TODAY))).toBe(sig(planned));
    expect(restoreSkipped(TODAY)).toBe(false);
  });

  it('si ya has entrenado por tu cuenta, pasarla a mañana no deja el día como descanso', () => {
    repo.saveProfile({ ...repo.getProfile(), workouts: [{ id: 'w1', date: TODAY, time: '08:00', kind: 'running', minutes: 30, rpe: 5 }] });
    expect(skipToday(TODAY, planned, true)).toEqual({ moved: true });
    expect(isRestMarked(repo.getProfile().restDates, TODAY)).toBe(false);
  });

  it('a mañana: mañana lleva la de hoy, aguanta los rehechos, y recuperarla deja la semana como estaba', () => {
    expect(movePlanFor(TODAY, planned)).not.toBeNull();
    repo.saveCachedSession(gen(TOMORROW));
    const before = sig(cached(TOMORROW));
    expect(skipToday(TODAY, planned, true)).toEqual({ moved: true });
    expect(sig(cached(TOMORROW))).toBe(sig(planned));
    resetUpcomingSessions(TODAY);
    expect(sig(cached(TOMORROW))).toBe(sig(planned));
    expect(cached(TODAY)?.skipped?.moved).toBe(true);
    expect(restoreSkipped(TODAY)).toBe(true);
    expect(sig(cached(TODAY))).toBe(sig(planned));
    expect(sig(cached(TOMORROW))).toBe(before);
    expect(isRestMarked(repo.getProfile().restDates, TODAY)).toBe(false);
  });
});

describe('lo apuntado antes como «otra cosa»', () => {
  const legacy = () => ({ date: TODAY, mesocycleWeek: 1 as const, isRestDay: false, blocks: [], source: 'custom' as const, customTitle: 'Fuerza libre', swapLabel: 'Otra cosa', editedByAthlete: true });
  const entry = { date: TODAY, mesocycleWeek: 1 as const, movementIds: [], rxOrScaled: 'rx' as const, rpe: 6, durationMin: 45 };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T20:00:00`));
    store.clear();
    repo.saveProfile(profile());
    repo.saveCachedSession(legacy());
    repo.appendHistoryEntry(entry);
  });
  afterEach(() => void vi.useRealTimers());

  it('se borra entero: fuera el registro y vuelve la sesión prevista; deshacer lo devuelve', () => {
    expect(isLegacyOther(cached(TODAY))).toBe(true);
    const undo = removeLegacyOther(TODAY);
    expect(repo.getHistory().some((h) => h.date === TODAY)).toBe(false);
    expect(isLegacyOther(cached(TODAY))).toBe(false);
    // La prevista: una sesión de entreno del plan, no un texto suelto.
    expect(cached(TODAY)?.source).toBeUndefined();
    expect(cached(TODAY)?.blocks.length).toBeGreaterThan(0);
    undo();
    expect(isLegacyOther(cached(TODAY))).toBe(true);
    expect(repo.getHistory().some((h) => h.date === TODAY)).toBe(true);
  });

  it('si se había apartado y se recupera, vuelve la sesión prevista y no el texto antiguo', () => {
    repo.deleteHistoryEntry(TODAY);
    skipToday(TODAY, cached(TODAY)!, false);
    expect(restoreSkipped(TODAY)).toBe(true);
    // La prevista: una sesión de entreno del plan, no un texto suelto.
    expect(cached(TODAY)?.source).toBeUndefined();
    expect(cached(TODAY)?.blocks.length).toBeGreaterThan(0);
  });
});

describe('la tira de la semana señala lo apartado', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    store.clear();
    repo.saveProfile(profile());
    repo.saveCachedSession(gen(TODAY));
  });
  afterEach(() => void vi.useRealTimers());

  it('sin hacer o pasada a mañana, y nada en los demás días', () => {
    const day = () => buildWeekDays(repo.getProfile(), [], [], TODAY, [new Date(`${TODAY}T12:00:00`)])[0];
    expect(day().skipped).toBeUndefined();
    skipToday(TODAY, gen(TODAY), false);
    expect(day().skipped).toBe('sin-hacer');
    restoreSkipped(TODAY);
    skipToday(TODAY, gen(TODAY), true);
    expect(day().skipped).toBe('movida');
  });
});
