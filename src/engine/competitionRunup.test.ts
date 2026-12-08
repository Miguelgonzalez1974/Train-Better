import { describe, expect, it } from 'vitest';
import type { Goal, Macrocycle } from '../data/athlete/types';
import { buildCompetitionRunup } from './competitionRunup';

const comp = (over: Partial<Goal> = {}): Goal => ({ id: 'c1', type: 'preparar-competicion', targetDate: '2027-03-06', emphasis: 'intensivo', createdAt: '2026-11-01T10:00:00Z', ...over });
const macro: Macrocycle = { id: 'm1', label: 'Temporada', startDate: '2026-11-02', endDate: '2027-03-01' };

describe('El camino hasta la competición (tarjeta de Objetivos)', () => {
  it('sin competición por delante no hay tarjeta', () => {
    expect(buildCompetitionRunup([], [macro], 4, '2026-12-08')).toBeNull();
    expect(buildCompetitionRunup([comp({ targetDate: '2026-12-01' })], [macro], 4, '2026-12-08')).toBeNull();
  });

  it('lejos de la fecha: cuatro tramos, hoy en la preparación y la frase dice cuándo empieza la cuenta atrás', () => {
    const r = buildCompetitionRunup([comp()], [macro], 4, '2026-12-08')!;
    expect(r.daysTo).toBe(88);
    expect(r.segments.map((s) => s.key)).toEqual(['preparacion', 'construccion', 'pico', 'taper']);
    expect(r.segments.find((s) => s.current)?.key).toBe('preparacion');
    expect(Math.round(r.segments.reduce((a, s) => a + s.widthPct, 0))).toBe(100);
    // El taper dura 7 días pero se ve.
    expect(r.segments.find((s) => s.key === 'taper')!.widthPct).toBeGreaterThanOrEqual(12);
    expect(r.todayPct).toBeGreaterThan(0);
    expect(r.todayPct).toBeLessThan(r.segments[0].widthPct);
    expect(r.line).toContain('6 feb');
  });

  it('dentro de los 28 días: el tramo de hoy es el del modo competición', () => {
    expect(buildCompetitionRunup([comp()], [macro], 4, '2027-02-10')!.segments.find((s) => s.current)?.key).toBe('construccion');
    expect(buildCompetitionRunup([comp()], [macro], 4, '2027-02-20')!.segments.find((s) => s.current)?.key).toBe('pico');
    const taper = buildCompetitionRunup([comp()], [macro], 4, '2027-03-02')!;
    expect(taper.segments.find((s) => s.current)?.key).toBe('taper');
    expect(taper.line.length).toBeGreaterThan(0);
  });

  it('fecha provisional y competición de varios días', () => {
    const r = buildCompetitionRunup([comp({ provisional: true, eventEndDate: '2027-03-07' })], [macro], 4, '2026-12-08')!;
    expect(r.provisional).toBe(true);
    expect(r.eventEnd).toBe('2027-03-07');
  });

  it('con la competición a menos de 28 días y el objetivo recién puesto, no hay tramo de preparación', () => {
    const r = buildCompetitionRunup([comp({ createdAt: '2027-02-20T10:00:00Z' })], [], 4, '2027-02-20')!;
    expect(r.segments.map((s) => s.key)).toEqual(['pico', 'taper']);
  });
});
