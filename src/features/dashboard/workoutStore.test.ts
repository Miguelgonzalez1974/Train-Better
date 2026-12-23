import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailySession, DayWorkout } from '../../data/athlete/types';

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
const { removeWorkoutEntry, saveWorkoutEntry } = await import('./workoutStore');
const { makeProfile } = await import('../../engine/__fixtures');

const TODAY = '2026-12-23';
const TOMORROW = '2026-12-24';
const session = (date: string): DailySession => ({ date, mesocycleWeek: 1, isRestDay: false, blocks: [] });
const extra: DayWorkout = { id: 'w1', date: TODAY, time: '18:00', kind: 'fuerza', minutes: 30, rpe: 5 };
const cached = () => Object.keys(repo.getProfile().sessionCache ?? {}).sort();

describe('guardar un entreno añadido a mano', () => {
  beforeEach(() => {
    store.clear();
    repo.saveProfile({ ...makeProfile(), sessionCache: { [TODAY]: session(TODAY), [TOMORROW]: session(TOMORROW) } });
  });

  it('desde el Dashboard, con la sesión sin empezar, se rehacen la de hoy y las que vienen', () => {
    saveWorkoutEntry(TODAY, extra);
    expect(repo.getProfile().workouts).toEqual([extra]);
    expect(cached()).toEqual([]);
  });

  it('desde la pestaña Sesión la de hoy no se toca (ni al borrar ni al deshacer)', () => {
    saveWorkoutEntry(TODAY, extra, true);
    expect(cached()).toEqual([TODAY]);
    const { undo } = removeWorkoutEntry(TODAY, extra.id, true);
    expect(cached()).toEqual([TODAY]);
    undo!();
    expect(repo.getProfile().workouts).toEqual([extra]);
    expect(cached()).toEqual([TODAY]);
  });

  it('si la sesión de hoy ya está empezada, tampoco se toca desde el Dashboard', () => {
    repo.saveProfile({ ...repo.getProfile(), workLog: [{ id: 's1', date: TODAY, movementId: 'back-squat', block: 'strength', setIndex: 0, reps: 5, loadKg: 100 }] as never });
    saveWorkoutEntry(TODAY, extra);
    expect(cached()).toEqual([TODAY]);
  });
});
