import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../../data/athlete/types';
import { assignPulse, type PulseTarget } from './heartDay';

const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m).getTime();
const rec = (startedAt: number, extra: Partial<WodHeartRecord> = {}): WodHeartRecord => ({
  date: '2026-12-12', startedAt, updatedAt: 1, durationSec: 900, coveredSec: 900, avg: 150, max: 175, sustainedMax: 172, zones: [60, 120, 300, 300, 120], maxRef: 185, rest: 55, ...extra,
});
const session: PulseTarget = { id: 'sesion', kind: 'sesion', name: 'CrossFit', detail: 'Spoto press + WOD', start: 10, minutes: 60, done: true };
const run: PulseTarget = { id: 'libre:r', kind: 'libre', name: 'Running', start: 18, minutes: 25, done: true };
const mob: PulseTarget = { id: 'mov:1', kind: 'movilidad', name: 'Movilidad', start: null, minutes: 10, done: true };

describe('a qué entreno del día pertenece cada pulso', () => {
  it('por el nombre: el del cronómetro (Running) o el del WOD (Fran) va a su fila', () => {
    const out = assignPulse([rec(at(18, 5), { label: 'Running' }), rec(at(10, 40), { label: 'Fran' })], [session, run, mob], ['Fran']);
    expect(out.get(at(18, 5))).toBe('libre:r');
    expect(out.get(at(10, 40))).toBe('sesion');
  });

  it('sin nombre, por la hora más cercana (dentro de hora y media)', () => {
    const out = assignPulse([rec(at(18, 10), { label: 'Cronómetro' }), rec(at(10, 30), { label: 'Cronómetro' })], [session, run], []);
    expect(out.get(at(18, 10))).toBe('libre:r');
    expect(out.get(at(10, 30))).toBe('sesion');
  });

  it('con un solo entreno y sin nombre, es de ese; con varios y sin pistas, se queda suelto', () => {
    expect(assignPulse([rec(at(21, 30))], [run], []).get(at(21, 30))).toBe('libre:r');
    expect(assignPulse([rec(at(21, 30), { label: 'Cronómetro' })], [session, run], []).has(at(21, 30))).toBe(false);
  });

  it('nunca se lo da a la movilidad ni a lo que no está hecho', () => {
    const pending: PulseTarget = { ...run, id: 'sesion-prevista', kind: 'sesion', done: false };
    expect(assignPulse([rec(at(18))], [mob, pending], []).size).toBe(0);
  });
});
