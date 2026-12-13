import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionHistoryEntry } from './types';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
});

const { localAthleteRepository: repo } = await import('./localRepository');

const entry = (date: string, extra: Partial<SessionHistoryEntry> = {}): SessionHistoryEntry => ({ date, mesocycleWeek: 2, movementIds: ['handstand-hold'], rxOrScaled: 'rx', rpe: 7, durationMin: 45, ...extra });

/** Una sesión guardada de ese día con un bloque de skill (de ahí se sabe de qué habilidad era). */
function cacheSkill(date: string) {
  const profile = repo.getProfile();
  const session = { date, blocks: [{ block: 'skill', movementId: 'handstand-hold', sets: 3, reps: '20 s' }] };
  store.set('train-better:profile', JSON.stringify({ ...profile, sessionCache: { ...(profile.sessionCache ?? {}), [date]: session } }));
}

function cacheTreeSkill(date: string) {
  const profile = repo.getProfile();
  const session = { date, blocks: [{ block: 'skill', movementId: 'negative-pull-up', sets: 4, reps: '4' }] };
  const goals = [{ id: 'g', type: 'mejorar-gimnasticos', emphasis: 'moderado', createdAt: '2026-10-01', movementId: 'strict-pull-up', targetDate: '2026-12-31' }];
  store.set('train-better:profile', JSON.stringify({ ...profile, goals, sessionCache: { ...(profile.sessionCache ?? {}), [date]: session } }));
}

describe('cómo salió el skill al cerrar la sesión', () => {
  beforeEach(() => store.clear());

  it('se guarda por habilidad y se quita al borrar el día', () => {
    cacheSkill('2026-12-10');
    repo.appendHistoryEntry(entry('2026-12-10', { skillOutcome: 'limpio' }));
    expect(repo.getProfile().skillFocus?.results?.hsw).toEqual([{ date: '2026-12-10', outcome: 'limpio' }]);
    repo.deleteHistoryEntry('2026-12-10');
    expect(repo.getProfile().skillFocus?.results?.hsw ?? []).toEqual([]);
  });

  it('un skill marcado como no hecho no guarda resultado', () => {
    cacheSkill('2026-12-10');
    repo.appendHistoryEntry(entry('2026-12-10', { skillOutcome: 'limpio', skipped: [{ block: 'skill' }] as SessionHistoryEntry['skipped'] }));
    expect(repo.getProfile().skillFocus?.results?.hsw ?? []).toEqual([]);
  });

  it('volver a registrar el día devuelve también el resultado', () => {
    cacheSkill('2026-12-10');
    repo.appendHistoryEntry(entry('2026-12-10', { skillOutcome: 'no' }));
    const snapshot = repo.snapshotDay('2026-12-10');
    repo.deleteHistoryEntry('2026-12-10');
    expect(repo.restoreDay(snapshot)).toBe(true);
    expect(repo.getProfile().skillFocus?.results?.hsw).toEqual([{ date: '2026-12-10', outcome: 'no' }]);
  });

  it('en un objetivo de gimnásticos con árbol se guarda bajo el movimiento objetivo', () => {
    cacheTreeSkill('2026-12-08');
    repo.appendHistoryEntry(entry('2026-12-08', { movementIds: ['negative-pull-up'], skillOutcome: 'justo' }));
    expect(repo.getProfile().skillFocus?.results?.['strict-pull-up']).toEqual([{ date: '2026-12-08', outcome: 'justo' }]);
    expect(repo.getProfile().skillFocus?.results?.hsw ?? []).toEqual([]);
  });
});
