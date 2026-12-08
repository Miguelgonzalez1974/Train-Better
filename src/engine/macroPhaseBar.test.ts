import { describe, expect, it } from 'vitest';
import type { Macrocycle } from '../data/athlete/types';
import { buildMacroPhaseBar, buildProgramWeeks, buildRampView } from './macroPhaseBar';

const macro = (extra: Partial<Macrocycle> = {}): Macrocycle => ({ id: 'm1', label: 'Temporada', startDate: '2026-11-02', endDate: '2027-03-01', ...extra });

describe('barra de fases del macrociclo', () => {
  it('con fases a medida: cuatro tramos con su ancho, hoy marcado y la frase del pico', () => {
    const bar = buildMacroPhaseBar(macro({ phaseWeeks: [5, 5, 4, 3] }), '2026-12-08');
    expect(bar.totalWeeks).toBe(17);
    expect(bar.segments.map((s) => [s.phaseIndex, s.weeks, s.state])).toEqual([
      [1, 5, 'pasado'],
      [2, 5, 'actual'],
      [3, 4, 'futuro'],
      [4, 3, 'futuro'],
    ]);
    expect(Math.round(bar.segments[0].widthPct)).toBe(29);
    expect(bar.todayPct).toBeGreaterThan(29);
    expect(bar.todayPct).toBeLessThan(32);
    expect(bar.line).toBe('Estás en intensificación, semana 1 de 5. El pico empieza el 11 ene.');
  });

  it('en el pico lo dice sin anunciar otro', () => {
    const bar = buildMacroPhaseBar(macro({ phaseWeeks: [5, 5, 4, 3] }), '2027-01-20');
    expect(bar.line).toBe('Estás en el pico, semana 2 de 4.');
  });

  it('sin fases a medida rota cada semana y no habla de «semana 1 de 1»', () => {
    const bar = buildMacroPhaseBar(macro(), '2026-11-10');
    expect(bar.segments).toHaveLength(17);
    expect(bar.line).toBe('Estás en intensificación. El pico empieza el 16 nov.');
  });

  it('un macro que aún no empieza no tiene hoy ni frase', () => {
    const bar = buildMacroPhaseBar(macro({ startDate: '2027-03-15', endDate: '2027-05-31' }), '2026-12-08');
    expect(bar.todayPct).toBeNull();
    expect(bar.line).toBeNull();
    expect(bar.segments.every((s) => s.state === 'futuro')).toBe(true);
  });
});

describe('rampa de vuelta por partes', () => {
  const ramp = { startDate: '2026-12-01', strengthWeeks: 4, olyWeeks: 4, wodWeeks: 3 };

  it('cada parte con su semana y la que llega antes', () => {
    const view = buildRampView(ramp, '2026-12-08');
    expect(view.parts.map((p) => [p.label, p.weekNow, p.weeks])).toEqual([
      ['Fuerza', 1, 4],
      ['Oly', 1, 4],
      ['WOD', 1, 3],
    ]);
    expect(view.endDate).toBe('2026-12-28');
    expect(view.line).toBe('WOD llega primero a tu carga completa: el 22 dic.');
  });

  it('si todas acaban a la vez, lo dice junto; sin partes en marcha, sin frase', () => {
    expect(buildRampView({ ...ramp, wodWeeks: 4 }, '2026-12-08').line).toBe('Todo vuelve a tu carga completa el 29 dic.');
    expect(buildRampView(ramp, '2027-01-10').line).toBeNull();
    expect(buildRampView({ ...ramp, olyWeeks: 0 }, '2026-12-08').parts.map((p) => p.key)).toEqual(['fuerza', 'wod']);
  });
});

describe('semanas de un programa de fuerza', () => {
  it('5/3/1: ocho casillas con lo que toca y la de hoy', () => {
    const w = buildProgramWeeks({ startDate: '2026-11-23', endDate: '2027-01-17', method: '531' }, '2026-12-08');
    expect(w.total).toBe(8);
    expect(w.now).toBe(2);
    expect(w.tags).toEqual(['5s', '3s', '5/3/1', 'Desc.', '5s', '3s', '5/3/1', 'Desc.']);
  });

  it('antes de empezar va a -1 y un método sin patrón no lleva etiquetas', () => {
    const w = buildProgramWeeks({ startDate: '2027-02-01', endDate: '2027-03-28', method: 'haltero' }, '2026-12-08');
    expect(w.now).toBe(-1);
    expect(w.tags.every((t) => t === '')).toBe(true);
  });
});
