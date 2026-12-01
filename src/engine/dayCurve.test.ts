import { describe, expect, it } from 'vitest';
import { buildDayCurve, curveAt } from './dayCurve';
import { dayDrain } from './energy';

const base = { morning: 86, nowHour: 15 as number | null, done: [], adjust: 0, pending: null };

describe('la curva de la energía del día', () => {
  it('sale de la preparación a las 7:00 y baja a 66 a las 23:00 sin entrenos', () => {
    const curve = buildDayCurve(base);
    expect(curve.points[0]).toEqual({ hour: 7, energy: 86 });
    expect(curve.points[curve.points.length - 1]).toEqual({ hour: 23, energy: 66 });
    expect(curve.points.every((p, i, all) => i === 0 || p.energy <= all[i - 1].energy)).toBe(true);
  });

  it('el punto de ahora coincide con el número que se enseña (86 menos el gasto)', () => {
    const curve = buildDayCurve(base);
    expect(curveAt(curve, 15)).toBe(86 - dayDrain(15));
  });

  it('cada entreno es un salto en su hora, con dos puntos en ella', () => {
    const curve = buildDayCurve({ ...base, nowHour: null, done: [{ name: 'CrossFit', hour: 18, cost: 15 }] });
    const at18 = curve.points.filter((p) => p.hour === 18);
    expect(at18).toHaveLength(2);
    expect(at18[0].energy - at18[1].energy).toBe(15);
    expect(curve.steps).toEqual([{ hour: 18, label: 'CrossFit', cost: 15, done: true }]);
    expect(curve.points[curve.points.length - 1].energy).toBe(86 - 20 - 15);
  });

  it('lo hecho sin hora se pone en ahora, y lo previsto cae en su hora y se marca como previsto', () => {
    const curve = buildDayCurve({ ...base, done: [{ name: 'Running', hour: null, cost: 6 }], pending: { name: 'Sesión', hour: 18, cost: 15 } });
    expect(curve.steps.map((s) => [s.label, s.hour, s.done])).toEqual([['Running', 15, true], ['Sesión', 18, false]]);
    expect(curveAt(curve, 15)).toBe(86 - dayDrain(15) - 6);
  });

  it('lo que suman el descanso o la respuesta de la noche entra ahora, y nada se sale de 0 a 100', () => {
    const curve = buildDayCurve({ ...base, nowHour: null, adjust: 14 });
    expect(curve.points[curve.points.length - 1].energy).toBe(86 - 20 + 14);
    const low = buildDayCurve({ ...base, morning: 12, nowHour: null, done: [{ name: 'Duro', hour: 9, cost: 40 }] });
    expect(Math.min(...low.points.map((p) => p.energy))).toBe(0);
    expect(Math.max(...buildDayCurve({ ...base, morning: 100, nowHour: null, adjust: 30 }).points.map((p) => p.energy))).toBe(100);
  });
});
