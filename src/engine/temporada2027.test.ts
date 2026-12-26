import { describe, expect, it } from 'vitest';
import { generateSessionForDate, planWeekLocks } from './generateSession';
import { makeProfile } from './__fixtures';
import { resolveMacrocyclePhase, totalMacrocycleWeeks } from './periodization';
import { testNotice, upcomingTests } from './levelTestPlan';
import { blockOrderOf } from '../features/planificacion/DaySessionBlocks';
import { roundToNearestPlate } from './oneRepMaxTables';
import { TEMPORADA_END, TEMPORADA_START, TEMPORADA_WEEKS, temporadaDay, temporadaMonday, temporadaWeekAt } from './temporada2027';
import { activateTemporada, backupBeforeTemporada, deactivateTemporada, isTemporadaActive } from './temporada2027Setup';
import type { DailySession } from '../data/athlete/types';

const base = makeProfile({ macrocycles: [{ id: 'old', label: 'Viejo', startDate: '2026-11-02', endDate: '2027-02-28' }], trainingDaysPerWeek: 5 });
const profile = activateTemporada(base, '2026-12-26');
const at = (iso: string): DailySession => generateSessionForDate(profile, [], new Date(`${iso}T12:00:00`), []);
const of = (s: DailySession, block: string) => s.blocks.filter((b) => b.block === block);
const order = (s: DailySession) => [...new Set(s.blocks.map((b) => b.block))].filter((b) => b === 'strength' || b === 'wod' || b === 'oly');

describe('Temporada 2027: el plan', () => {
  it('son 26 semanas del 4 de enero al 30 de junio', () => {
    expect(TEMPORADA_WEEKS).toHaveLength(26);
    expect(temporadaMonday(1)).toBe(TEMPORADA_START);
    expect(temporadaWeekAt(TEMPORADA_END)?.n).toBe(26);
    expect(temporadaWeekAt('2027-01-03')).toBeNull();
    expect(temporadaWeekAt('2027-07-01')).toBeNull();
    // La Semana Santa de 2027 (28 de marzo, Domingo de Resurrección) cae en la semana de descarga.
    expect(temporadaWeekAt('2027-03-25')?.block).toBe('santa');
  });

  it('el oly que va después del WOD no pasa del 80 %, y en el pico un día a la semana va pesado y antes', () => {
    for (const w of TEMPORADA_WEEKS) {
      for (let i = 0; i < 6; i++) {
        const d = new Date(`${temporadaMonday(w.n)}T12:00:00`);
        d.setDate(d.getDate() + i);
        const day = temporadaDay(d.toISOString().slice(0, 10));
        if (!day || day.olyFirst) continue;
        for (const o of day.oly) expect(o.pct).toBeLessThanOrEqual(80);
      }
    }
    expect(temporadaDay('2027-05-10')?.olyFirst).toBe(false); // semana 19: el pesado es el martes
    expect(temporadaDay('2027-05-11')).toMatchObject({ olyFirst: true, oly: [{ movementId: 'clean-and-jerk', pct: 83 }] });
  });

  it('al activarla recorta el macro de antes al 3 de enero y pasa a 6 días; al desactivarla vuelve lo de antes', () => {
    expect(isTemporadaActive(profile)).toBe(true);
    expect(profile.trainingDaysPerWeek).toBe(6);
    expect(profile.macrocycles[0]).toMatchObject({ id: 'old', endDate: '2027-01-03' });
    const back = deactivateTemporada(profile, backupBeforeTemporada(base), '2026-12-26');
    expect(back.macrocycles).toEqual(base.macrocycles);
    expect(back.trainingDaysPerWeek).toBe(5);
  });
});

describe('Temporada 2027: las sesiones', () => {
  it('semana 2: series y porcentajes del plan, fuerza, WOD y oly en ese orden', () => {
    const lunes = at('2027-01-11');
    expect(lunes.planLabel).toBe('Semana 2 · Base');
    expect(of(lunes, 'strength')[0]).toMatchObject({ movementId: 'back-squat', sets: 5, reps: '8', loadKg: roundToNearestPlate(profile.prs.backSquat * 0.65) });
    expect(of(lunes, 'oly')).toEqual([expect.objectContaining({ movementId: 'snatch', sets: 5, reps: '3', loadKg: roundToNearestPlate(profile.prs.snatch * 0.65) })]);
    expect(order(lunes)).toEqual(['strength', 'wod', 'oly']);
    expect(of(at('2027-01-12'), 'strength')[0].movementId).toBe('bench-press');
    expect(of(at('2027-01-13'), 'strength')[0].movementId).toBe('strict-press');
    expect(of(at('2027-01-15'), 'strength')[0]).toMatchObject({ movementId: 'deadlift', sets: 4 });
    expect(of(at('2027-01-15'), 'oly').map((b) => b.movementId)).toEqual(['snatch', 'clean-and-jerk']);
    const sabado = at('2027-01-16');
    expect(of(sabado, 'strength')[0].movementId).toBe('front-squat');
    expect(of(sabado, 'wod').length).toBeGreaterThan(0);
    expect(of(sabado, 'oly')).toHaveLength(0);
  });

  it('el jueves es de recuperación y el domingo de descanso', () => {
    const jueves = at('2027-01-14');
    expect(of(jueves, 'strength')).toHaveLength(0);
    expect(of(jueves, 'oly')).toHaveLength(0);
    expect(at('2027-01-17').isRestDay).toBe(true);
  });

  it('festivos y cierre: día de movilidad', () => {
    for (const iso of ['2027-01-06', '2027-03-26', '2027-05-01', '2027-06-29']) {
      expect(at(iso).isRestDay, iso).toBe(true);
      expect(at(iso).coachReasons?.[0]).toMatch(/movilidad/);
    }
  });

  it('semana 1: máximos, con Fran, remo y 5 km como tests', () => {
    const lunes = at('2027-01-04');
    expect(of(lunes, 'strength')).toEqual([expect.objectContaining({ movementId: 'back-squat', format: 'Test 1RM' })]);
    expect(of(lunes, 'oly')).toEqual([expect.objectContaining({ movementId: 'snatch', format: 'Test 1RM' })]);
    expect(of(lunes, 'wod')).toHaveLength(0);
    expect(order(lunes)).toEqual(['oly', 'strength']);
    expect(at('2027-01-05').levelTest).toEqual({ key: 'fran' });
    expect(at('2027-01-07').levelTest).toEqual({ key: 'row2k' });
    expect(of(at('2027-01-07'), 'skill').map((b) => b.movementId)).toEqual(['bar-muscle-up', 'handstand-walk']);
    expect(at('2027-01-09').levelTest).toEqual({ key: 'run5k' });
  });

  it('la pantalla respeta el orden del plan: en los tests el oly primero; el jueves, la gimnasia antes del remo', () => {
    expect(blockOrderOf(at('2027-01-04')).slice(0, 3)).toEqual(['warmup', 'oly', 'strength']);
    expect(blockOrderOf(at('2027-01-05')).slice(0, 4)).toEqual(['warmup', 'oly', 'strength', 'wod']);
    expect(blockOrderOf(at('2027-01-07')).slice(0, 3)).toEqual(['warmup', 'skill', 'wod']);
    expect(blockOrderOf(at('2027-01-11')).slice(0, 4)).toEqual(['warmup', 'strength', 'wod', 'oly']);
  });

  it('los tests son los del plan y los de cada 4 semanas no salen pegados a ellos', () => {
    expect(upcomingTests(profile, [], '2027-01-04', 3)).toEqual([
      { key: 'fran', date: '2027-01-05' },
      { key: 'row2k', date: '2027-01-07' },
      { key: 'run5k', date: '2027-01-09' },
    ]);
    expect(testNotice(profile, [], '2027-01-04')).toBeNull();
    expect(at('2027-01-11').levelTest).toBeUndefined();
    expect(at('2027-01-25').levelTest).toBeUndefined();
    expect(upcomingTests(profile, [], '2027-01-11', 1)[0].date >= '2027-02-22').toBe(true);
  });

  it('cuenta 26 semanas y no anuncia un énfasis que no cambia el plan', () => {
    expect(totalMacrocycleWeeks(profile.macrocycles.find((m) => m.plan)!)).toBe(26);
    expect(at('2027-01-11').profileEmphasis).toBeUndefined();
  });

  it('en la fase de fuerza el oly va en olas y la semana suave baja las series', () => {
    const olas = of(at('2027-03-29'), 'oly')[0];
    expect(olas).toMatchObject({ waveSize: 3, sets: 6, reps: '3-2-1' });
    expect(olas.setPlan?.[olas.setPlan.length - 1]?.kg).toBe(roundToNearestPlate(profile.prs.snatch * 0.75));
    expect(of(at('2027-03-22'), 'strength')[0]).toMatchObject({ sets: 3, reps: '3' });
  });

  it('una sensación alta o una carga acumulada no cambian los kilos del plan', () => {
    const hard = Array.from({ length: 12 }, (_, i) => ({ date: `2027-01-${String(4 + i).padStart(2, '0')}`, movementIds: ['back-squat'], rxOrScaled: 'rx' as const, rpe: 10, durationMin: 150, mesocycleWeek: 1 }));
    const s = generateSessionForDate(profile, hard, new Date('2027-01-18T12:00:00'), []);
    expect(of(s, 'strength')[0].loadKg).toBe(roundToNearestPlate(profile.prs.backSquat * 0.68));
    expect(s.deloadReason).toBeUndefined();
  });

  it('las fases del macro siguen el plan', () => {
    const macro = profile.macrocycles.find((m) => m.plan)!;
    expect(resolveMacrocyclePhase(macro, new Date('2027-01-11T12:00:00')).phaseIndex).toBe(1);
    expect(resolveMacrocyclePhase(macro, new Date('2027-03-24T12:00:00')).phaseIndex).toBe(4);
    expect(resolveMacrocyclePhase(macro, new Date('2027-05-05T12:00:00')).phaseIndex).toBe(3);
  });

  it('se puede planificar cualquier semana y generar todos los días sin fallos', () => {
    for (const w of TEMPORADA_WEEKS) {
      const monday = new Date(`${temporadaMonday(w.n)}T12:00:00`);
      expect(() => planWeekLocks(profile, [], monday, [])).not.toThrow();
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(d.getDate() + i);
        const s = generateSessionForDate(profile, [], d, []);
        if (!s.isRestDay) expect(s.blocks.length, s.date).toBeGreaterThan(0);
      }
    }
  }, 120_000);

  it('antes del 4 de enero nada cambia respecto al macro de antes', () => {
    const before = generateSessionForDate(base, [], new Date('2026-12-28T12:00:00'), []);
    const trimmed = generateSessionForDate({ ...profile, trainingDaysPerWeek: 5 }, [], new Date('2026-12-28T12:00:00'), []);
    expect(trimmed.blocks).toEqual(before.blocks);
  });
});
