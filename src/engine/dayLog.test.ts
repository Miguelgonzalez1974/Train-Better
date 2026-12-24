import { describe, expect, it } from 'vitest';
import type { DailySession, SessionHistoryEntry, WorkSetEntry } from '../data/athlete/types';
import { buildDayRecord, setsText, updatedDayLog } from './dayLog';

const set = (n: number, kg: number, reps: number, movementId = 'back-squat', block: 'strength' | 'oly' = 'strength'): WorkSetEntry => ({ date: '2026-12-18', movementId, block, setNumber: n, kg, reps }) as WorkSetEntry;

const entry = (patch: Partial<SessionHistoryEntry> = {}): SessionHistoryEntry =>
  ({ date: '2026-12-18', movementIds: [], rxOrScaled: 'rx', rpe: 7, durationMin: 73, wodResult: { scoreType: 'time', value: '5:42' }, ...patch }) as SessionHistoryEntry;

const session = {
  date: '2026-12-18',
  blocks: [
    { block: 'strength', movementId: 'back-squat', sets: 3, reps: '5-3-1', loadKg: 107.5 },
    { block: 'wod', movementId: 'thruster', reps: '21-15-9', loadKg: 43 },
    { block: 'accessory', movementId: 'hammer-curl', sets: 3, reps: '10', loadKg: 10 },
  ],
} as unknown as DailySession;

describe('el resumen de un día', () => {
  it('escribe las series iguales juntas y las distintas una a una', () => {
    expect(setsText([set(1, 30, 10), set(2, 30, 10)])).toBe('2×10 · 30 kg');
    expect(setsText([set(1, 60, 5), set(2, 90, 3), set(3, 107.5, 1)])).toBe('5×60 · 3×90 · 1×107,5 kg');
    expect(setsText([set(1, 0, 8), set(2, 0, 8)])).toBe('2×8');
  });

  it('separa fuerza, WOD con su resultado y accesorio', () => {
    const rows = buildDayRecord(entry(), session, [set(1, 60, 5), set(2, 107.5, 1)]).rows;
    expect(rows.map((r) => r.part)).toEqual(['fuerza', 'wod', 'accesorio']);
    expect(rows[0].text).toBe('5×60 · 1×107,5 kg');
    expect(rows[1].text).toBe('5:42 · Rx');
    expect(rows[2].text).toBe('3×10 · 10 kg');
  });

  it('sin series anotadas enseña lo previsto, marcado como tal; lo saltado no sale', () => {
    const rows = buildDayRecord(entry({ skipped: [{ block: 'accessory' }] as SessionHistoryEntry['skipped'] }), session, []).rows;
    expect(rows[0]).toMatchObject({ part: 'fuerza', planned: true, text: '3×5-3-1 · 107,5 kg' });
    expect(rows.some((r) => r.part === 'accesorio')).toBe(false);
  });

  it('cuando la sesión caduca o las series se caen del registro, conserva lo archivado', () => {
    const first = updatedDayLog(undefined, [entry()], { '2026-12-18': session }, [set(1, 107.5, 1)]);
    const later = updatedDayLog(first, [entry()], {}, []);
    expect(later[0].rows.map((r) => r.part)).toEqual(['fuerza', 'wod', 'accesorio']);
    expect(later[0].rows[0].text).toBe('1×1 · 107,5 kg');
  });
});
