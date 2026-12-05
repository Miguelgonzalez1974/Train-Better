import { describe, expect, it } from 'vitest';
import type { DailySession } from '../../data/athlete/types';
import { toHistoryEntry } from '../../engine/generateSession';
import { otherDaySession } from './otherActivity';
import { canLogSession, isOwnSession, keepingOwnText } from './ownSession';
import { buildClosedEntry } from './sessionClose';

const own: DailySession = { date: '2026-12-05', mesocycleWeek: 0, isRestDay: false, blocks: [], source: 'custom', customTitle: 'Fran a mi manera', customNote: 'Back squat 5x3 a 105\n21-15-9: 8:40', swapLabel: 'Tu sesión' };
const planned: DailySession = { date: '2026-12-05', mesocycleWeek: 1, isRestDay: false, blocks: [{ block: 'strength', movementId: 'back-squat', sets: 5, reps: '3', loadKg: 100 }] };

describe('sesión propia', () => {
  it('se reconoce la escrita por el atleta, no un día «otra cosa»', () => {
    expect(isOwnSession(own)).toBe(true);
    expect(isOwnSession(otherDaySession('2026-12-05', 1, { kind: 'running' }))).toBe(false);
    expect(isOwnSession(planned)).toBe(false);
    expect(isOwnSession(null)).toBe(false);
  });

  it('se puede anotar la propia (sin bloques) y la prevista; ni descanso ni «otra cosa»', () => {
    expect(canLogSession(own)).toBe(true);
    expect(canLogSession(planned)).toBe(true);
    expect(canLogSession(otherDaySession('2026-12-05', 1, { kind: 'running' }))).toBe(false);
    expect(canLogSession({ ...planned, isRestDay: true })).toBe(false);
    expect(canLogSession({ ...planned, blocks: [] })).toBe(false);
    expect(canLogSession(null)).toBe(false);
  });

  it('al cerrarla queda un día con su esfuerzo y sus minutos, sin WOD ni ejercicios', () => {
    const entry = buildClosedEntry({ session: own, prs: {} as never, skips: {}, rxOrScaled: 'rx', rpe: 8, durationMin: 55, wodResults: {}, wodParts: [] });
    expect(entry).toMatchObject({ date: '2026-12-05', rpe: 8, durationMin: 55, movementIds: [] });
    expect(entry.wodCategories).toBeUndefined();
  });

  it('«Hice otra cosa» encima conserva lo escrito y sigue siendo propia', () => {
    const done = keepingOwnText(otherDaySession('2026-12-05', 0, { kind: 'clase' }), own);
    expect(done.customTitle).toBe('Clase de CrossFit');
    expect(done.customNote).toContain('sin detalle de bloques');
    expect(done.customNote).toContain('Tenías escrito:\nBack squat 5x3 a 105');
    expect(isOwnSession(done)).toBe(true);
    expect(toHistoryEntry(done, 'rx', 7, 60).movementIds).toEqual([]);
  });

  it('sobre la sesión del plan, «Hice otra cosa» queda como siempre', () => {
    const done = otherDaySession('2026-12-05', 1, { kind: 'clase' });
    expect(keepingOwnText(done, planned)).toBe(done);
  });
});
