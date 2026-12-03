import { describe, expect, it } from 'vitest';
import { beatRate, gaugePosition, markerDegrees, smoothBpm, SMOOTHING } from './zoneGauge';

/** Reposo 60 y máximo 180: las zonas empiezan en 132, 144, 156 y 168 (60 + 0,6/0,7/0,8/0,9 × 120). */
const ref = { rest: 60, maxRef: 180 };

describe('el latido del corazón del reloj', () => {
  it('va al ritmo del pulso, con topes', () => {
    expect(beatRate(60)).toBe(1);
    expect(beatRate(150)).toBe(2.5);
    expect(beatRate(5)).toBeCloseTo(40 / 60);
    expect(beatRate(400)).toBeCloseTo(220 / 60);
  });
});

describe('el arco de zonas del reloj', () => {
  it('cada zona ocupa un tramo entero del arco', () => {
    expect(gaugePosition(132, ref)).toEqual({ zone: 1, units: 1 });
    expect(gaugePosition(144, ref)).toEqual({ zone: 2, units: 2 });
    expect(gaugePosition(168, ref)).toEqual({ zone: 4, units: 4 });
  });

  it('dentro de una zona la marca avanza con el pulso', () => {
    expect(gaugePosition(138, ref).zone).toBe(1);
    expect(gaugePosition(138, ref).units).toBeCloseTo(1.5);
    expect(gaugePosition(150, ref).units).toBeCloseTo(2.5);
    expect(gaugePosition(174, ref).zone).toBe(4);
    expect(gaugePosition(174, ref).units).toBeCloseTo(4.5);
  });

  it('por debajo del reposo la marca queda al principio y por encima del máximo al final', () => {
    expect(gaugePosition(40, ref)).toEqual({ zone: 0, units: 0 });
    expect(gaugePosition(200, ref)).toEqual({ zone: 4, units: 5 });
  });

  it('el ángulo sale del principio del arco y 54° por zona', () => {
    expect(markerDegrees(0)).toBe(135);
    expect(markerDegrees(2.5)).toBe(270);
    expect(markerDegrees(5)).toBe(405);
  });

  it('una lectura suelta mueve poco la marca y, si se mantiene, llega', () => {
    expect(smoothBpm(null, 150)).toBe(150);
    expect(smoothBpm(120, 180)).toBeCloseTo(120 + 60 * SMOOTHING);
    let shown: number | null = 120;
    for (let i = 0; i < 12; i += 1) shown = smoothBpm(shown, 180);
    expect(Math.round(shown as number)).toBe(180);
  });
});
