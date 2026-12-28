import { describe, expect, it } from 'vitest';
import { consecutiveDates, makeProfile, allIdsResolve, simulateSessions } from './__fixtures';
import { getMovementById } from '../data/movements';
import type { DailySession, SessionBlockResult } from '../data/athlete/types';
import { WOD_WARMUP_SUBGROUP } from './warmupSubgroups';

/** El calentamiento del WOD, que va en su tarjeta: pulso, movimientos parecidos y los del WOD hasta la última ronda con el peso del WOD. */
const SUB = WOD_WARMUP_SUBGROUP;
const sessions = simulateSessions(makeProfile({ trainingDaysPerWeek: 6 }), consecutiveDates('2026-02-02', 56));
const ramp = (s: DailySession) => s.blocks.filter((b) => b.block === 'warmup' && b.subgroup === SUB);
const wodLoadOf = (s: DailySession, id: string): number | undefined => {
  for (const b of s.blocks.filter((x) => x.block === 'wod')) {
    const kg = b.benchmarkLoads?.[id] ?? (b.movementId === id ? b.loadKg : undefined);
    if (kg) return kg;
  }
  return undefined;
};

describe('calentamiento específico del WOD', () => {
  it('todos los movimientos existen y cada entrada trae su dosis', () => {
    // Con los movimientos del WOD (con pulso delante); un WOD solo de remo o carrera cae al calentamiento clásico, sin dosis.
    const withRamp = sessions.filter((s) => ramp(s)[0]?.reps === '2 min');
    expect(withRamp.length).toBeGreaterThan(10);
    for (const s of withRamp) {
      expect(allIdsResolve(s).ok).toBe(true);
      for (const b of ramp(s)) expect(b.reps, `${s.date} ${b.movementId}`).toBeTruthy();
    }
  });

  it('el primer ejercicio es el pulso (2 min) y no se hace rampa con lo que ya calienta (remo, bici, carrera)', () => {
    for (const s of sessions.filter((x) => ramp(x).some((b) => b.reps === '2 min'))) {
      expect(ramp(s)[0].reps).toBe('2 min');
      const rest = ramp(s).slice(1).map((b) => b.movementId);
      for (const skip of ['run', 'shuttle-run', 'ski-erg']) expect(rest).not.toContain(skip);
    }
  });

  it('un movimiento del WOD con peso termina la rampa con ese peso', () => {
    let checked = 0;
    for (const s of sessions) {
      for (const b of ramp(s)) {
        const kg = wodLoadOf(s, b.movementId);
        if (kg && b.reps?.includes(' kg')) {
          expect(b.reps).toContain(`3 a ${kg} kg`);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('con parecidos, la primera ronda no repite el movimiento del WOD y se explica en la nota', () => {
    const withAnalogs = sessions.filter((s) => ramp(s).some((b) => b.reps === '8 ligeras'));
    expect(withAnalogs.length).toBeGreaterThan(0);
    for (const s of withAnalogs) {
      const wodIds = new Set(s.blocks.filter((b) => b.block === 'wod').flatMap((b) => [b.movementId, ...Object.keys(b.benchmarkLoads ?? {})]));
      for (const b of ramp(s).filter((x) => x.reps === '8 ligeras')) expect(wodIds.has(b.movementId)).toBe(false);
      expect(ramp(s)[0].notes).toContain('parecidos al WOD');
    }
  });

  it('va variando: no son siempre los mismos parecidos', () => {
    const analogs = new Set(sessions.flatMap((s) => ramp(s).filter((b: SessionBlockResult) => b.reps === '8 ligeras').map((b) => b.movementId)));
    expect(analogs.size).toBeGreaterThan(2);
    for (const id of analogs) expect(getMovementById(id)).toBeTruthy();
  });
});
