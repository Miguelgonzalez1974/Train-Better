import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeProfile, snapshotSyncBase } from './mergeProfile';
import { DEFAULT_PROFILE } from './types';
import type { AthleteProfile, SessionHistoryEntry } from './types';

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

const base = (): AthleteProfile => JSON.parse(JSON.stringify(DEFAULT_PROFILE));
const entry = (date: string): SessionHistoryEntry => ({ date, mesocycleWeek: 2, movementIds: ['thruster'], rxOrScaled: 'rx', rpe: 7, durationMin: 60, wodResult: { scoreType: 'time', value: '5:42' } });

describe('archivo de días del calendario', () => {
  beforeEach(() => store.clear());

  it('guarda cada día al anotar la sesión, aguanta más que el historial y se va al borrarla', () => {
    for (let i = 1; i <= 31; i++) repo.appendHistoryEntry(entry(`2026-10-${String(i).padStart(2, '0')}`));
    expect(repo.getHistory()).toHaveLength(30);
    expect(repo.getProfile().dayLog).toHaveLength(31);
    repo.deleteHistoryEntry('2026-10-31');
    expect(repo.getProfile().dayLog?.map((d) => d.date)).not.toContain('2026-10-31');
  });

  it('al sincronizar, un día borrado desde la última vez no vuelve', () => {
    const day = (date: string) => ({ date, rows: [] });
    const remote = { ...base(), dayLog: [day('2026-12-01'), day('2026-12-02')] };
    const local = { ...base(), dayLog: [day('2026-12-01')] };
    expect(mergeProfile(remote, local).dayLog).toHaveLength(2);
    expect(mergeProfile(remote, local, [], [], snapshotSyncBase(remote, [])).dayLog?.map((d) => d.date)).toEqual(['2026-12-01']);
  });
});
