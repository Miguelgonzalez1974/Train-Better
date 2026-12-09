import { describe, it, expect } from 'vitest';
import { describeWodIntervals, wodIntervalsOf } from './wodIntervals';

describe('WODs por intervalos', () => {
  it('Good Grief: 5 × 3 min con 1 min de descanso = 19 min', () => {
    const iv = wodIntervalsOf("5 rondas x AMRAP 3 min con 1 min de descanso entre rondas: 4 devil's press, 6 toes to bar, 24 double-unders");
    expect(iv?.totalSeconds).toBe(19 * 60);
    expect(describeWodIntervals(iv!)).toBe('5 × 3 min con 1 min de descanso · 19 min en total');
  });

  it('bloques iguales y desiguales', () => {
    expect(wodIntervalsOf('5 rondas de AMRAP 4 min con 4 min de descanso entre rondas: x')?.totalSeconds).toBe((20 + 16) * 60);
    expect(wodIntervalsOf('3 bloques de AMRAP 4 (reps descendentes 20-15-10) con 4 min de descanso')?.totalSeconds).toBe((12 + 8) * 60);
    const odd = wodIntervalsOf('Bloques AMRAP 2-2-2-3 con 1 min de descanso entre bloques');
    expect(odd?.totalSeconds).toBe((9 + 3) * 60);
    expect(describeWodIntervals(odd!)).toBe('4 bloques (2-2-2-3 min) con 1 min de descanso · 12 min en total');
  });

  it('el formato que genera la app: Al máximo · 5 x 3:00 (1:00 descanso)', () => {
    const iv = wodIntervalsOf('Al máximo · 5 x 3:00 (1:00 descanso) — puntúa reps totales');
    expect(iv?.totalSeconds).toBe(19 * 60);
    expect(describeWodIntervals(iv!)).toBe('5 × 3 min con 1 min de descanso · 19 min en total');
    expect(wodIntervalsOf('Al máximo · 4 x 3:00 (1:00 descanso) — puntúa reps totales')?.totalSeconds).toBe(15 * 60);
  });

  it('WODs reales «N rounds for max reps» leen el texto original', async () => {
    const w = (await import('../data/library/pushjerkWods.json')).default as { date: string; header: string; original: string }[];
    const notes = (date: string) => 'Estructura original:\n' + w.find((o) => o.date === date && /max reps/i.test(o.header))!.original;
    const fmt = (date: string) => 'Al máximo — WOD real: ' + w.find((o) => o.date === date && /max reps/i.test(o.header))!.header;
    // Tu WOD: 5 × (3 min de trabajo + 1 min de descanso) = 19 min
    const mine = wodIntervalsOf(fmt('2020-12-29'), notes('2020-12-29'));
    expect(mine?.totalSeconds).toBe(19 * 60);
    expect(describeWodIntervals(mine!)).toBe('5 × 3 min con 1 min de descanso · 19 min en total');
    expect(wodIntervalsOf(fmt('2025-12-08'), notes('2025-12-08'))?.totalSeconds).toBe(5 * 150 - 60);
    expect(wodIntervalsOf(fmt('2026-06-11'), notes('2026-06-11'))?.totalSeconds).toBe(11 * 60);
    expect(wodIntervalsOf(fmt('2026-09-07'), notes('2026-09-07'))?.totalSeconds).toBe(19 * 60);
    expect(wodIntervalsOf('Al máximo — WOD real: 5 rounds for max reps')).toBeNull();
  });

  it('un WOD normal no es por intervalos', () => {
    expect(wodIntervalsOf('For Time: 21-15-9 thrusters y pull-ups')).toBeNull();
    expect(wodIntervalsOf('AMRAP 20 min: 5 pull-ups')).toBeNull();
    expect(wodIntervalsOf('EMOM 10 min con 1 min de descanso')).toBeNull();
    expect(wodIntervalsOf(undefined)).toBeNull();
  });
});
