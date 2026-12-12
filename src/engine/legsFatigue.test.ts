import { describe, expect, it } from 'vitest';
import type { DayWorkout } from '../data/athlete/types';
import { legsFatigueFromYesterday, withLegsFatigue } from './legsFatigue';

const w = (extra: Partial<DayWorkout>): DayWorkout => ({ id: 'w1', date: '2026-12-11', time: '18:00', kind: 'running', minutes: 45, rpe: 8, ...extra });
const none = { sessionCache: undefined };

describe('las piernas de ayer', () => {
  it('una carrera dura de ayer carga muslos y gemelos', () => {
    const r = legsFatigueFromYesterday({ workouts: [w({})], ...none }, [], '2026-12-12');
    expect(r?.zones).toEqual({ 'muslo-i': 2, 'muslo-d': 2, 'gemelo-i': 2, 'gemelo-d': 2 });
    expect(r?.what).toBe('corriste fuerte (RPE 8, 45 min)');
  });

  it('la bici solo carga los muslos', () => {
    const r = legsFatigueFromYesterday({ workouts: [w({ kind: 'bici', rpe: 7 })], ...none }, [], '2026-12-12');
    expect(Object.keys(r?.zones ?? {}).sort()).toEqual(['muslo-d', 'muslo-i']);
  });

  it('suave, de otro día o de otro tipo no cuenta', () => {
    expect(legsFatigueFromYesterday({ workouts: [w({ rpe: 5 })], ...none }, [], '2026-12-12')).toBeNull();
    expect(legsFatigueFromYesterday({ workouts: [w({ date: '2026-12-10' })], ...none }, [], '2026-12-12')).toBeNull();
    expect(legsFatigueFromYesterday({ workouts: [w({ kind: 'fuerza', rpe: 9 }), w({ id: 'w2', kind: 'clase', rpe: 9 })], ...none }, [], '2026-12-12')).toBeNull();
  });

  it('una salida larga con un punto menos también cuenta', () => {
    expect(legsFatigueFromYesterday({ workouts: [w({ rpe: 6, minutes: 90 })], ...none }, [], '2026-12-12')).not.toBeNull();
    expect(legsFatigueFromYesterday({ workouts: [w({ rpe: 6, minutes: 40 })], ...none }, [], '2026-12-12')).toBeNull();
  });

  it('un «hice otra cosa» sin nombre propio se reconoce por su título', () => {
    const cache = { '2026-12-11': { date: '2026-12-11', mesocycleWeek: 1, isRestDay: false, blocks: [], source: 'custom', customTitle: 'Running' } } as never;
    const r = legsFatigueFromYesterday({ workouts: [], sessionCache: cache }, [{ date: '2026-12-11', rpe: 8, durationMin: 50 }], '2026-12-12');
    expect(r?.what).toBe('corriste fuerte (RPE 8, 50 min)');
    const named = { '2026-12-11': { ...(cache as Record<string, object>)['2026-12-11'], customTitle: 'Spinning' } } as never;
    expect(legsFatigueFromYesterday({ workouts: [], sessionCache: named }, [{ date: '2026-12-11', rpe: 8, durationMin: 50 }], '2026-12-12')).toBeNull();
  });

  it('se suma a las agujetas del check-in: gana el nivel más alto', () => {
    const legs = legsFatigueFromYesterday({ workouts: [w({})], ...none }, [], '2026-12-12');
    expect(withLegsFatigue({ 'muslo-i': 1, lumbar: 1 }, legs)).toEqual({ 'muslo-i': 2, lumbar: 1, 'muslo-d': 2, 'gemelo-i': 2, 'gemelo-d': 2 });
    expect(withLegsFatigue({ lumbar: 1 }, null)).toEqual({ lumbar: 1 });
  });
});
