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
const { movePlanFor, restoreSkipped, skipToday } = await import('./skipStore');
const { resetUpcomingSessions } = await import('../../lib/sessionCacheReset');
const { refreshTodaySession } = await import('../dashboard/todaySession');
const { makeProfile } = await import('../../engine/__fixtures');
const { generateSessionForDate } = await import('../../engine/generateSession');
const { isRestMarked } = await import('../../engine/restDays');
const { addDaysIso } = await import('../../engine/periodization');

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
