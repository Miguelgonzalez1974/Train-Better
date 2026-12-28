import { describe, expect, it } from 'vitest';
import { rampToWork, withApproach } from './approach';
import { generateSessionForDate } from './generateSession';
import { makeMacro, makeProfile } from './__fixtures';
import { blockGroupsOf } from '../features/planificacion/DaySessionBlocks';
import { STRENGTH_WARMUP_SUBGROUP } from './warmupSubgroups';

describe('la aproximación de la fuerza', () => {
  it('sube desde la barra hasta por debajo del peso de trabajo', () => {
    expect(rampToWork(90)).toBe('barra × 10 · 45 kg × 5 · 62,5 kg × 3 · 77,5 kg × 2');
    expect(rampToWork(40)).toBe('barra × 10 · 27,5 kg × 3 · 35 kg × 2');
    expect(rampToWork(20)).toBeUndefined();
  });

  it('solo en el levantamiento principal con barra y si el plan no la trae', () => {
    const lift = { block: 'strength' as const, movementId: 'back-squat', sets: 5, reps: '5', loadKg: 100 };
    const partner = { block: 'strength' as const, movementId: 'romanian-deadlift', sets: 3, reps: '8', loadKg: 60 };
    const [main, second] = withApproach([lift, partner]);
    expect(main.approach).toContain('50 kg × 5');
    expect(second.approach).toBeUndefined();
    expect(withApproach([{ ...lift, approach: 'barra × 10' }])[0].approach).toBe('barra × 10');
  });
});

describe('el calentamiento repartido por tarjetas', () => {
  it('el general queda sin el WOD ni el ejercicio de la fuerza', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6, macrocycles: [makeMacro()] });
    let checked = 0;
    for (let i = 0; i < 14; i++) {
      const session = generateSessionForDate(profile, [], new Date(2026, 1, 2 + i, 12), []);
      if (session.isRestDay || !session.blocks.some((b) => b.block === 'strength') || !session.blocks.some((b) => b.block === 'wod')) continue;
      checked++;
      const groups = blockGroupsOf(session);
      const keys = groups.map((g) => g.key);
      expect(keys, session.date).toContain('strength-warmup');
      expect(keys.indexOf('strength-warmup')).toBe(keys.indexOf('strength') - 1);
      expect(keys.indexOf('wod-warmup')).toBe(keys.indexOf('wod') - 1);
      const general = groups.find((g) => g.key === 'warmup')!.results;
      expect(general.some((b) => b.reps !== undefined || b.subgroup === STRENGTH_WARMUP_SUBGROUP), session.date).toBe(false);
    }
    expect(checked).toBeGreaterThan(3);
  });
});

describe('una sesión guardada con el calentamiento antiguo', () => {
  it('pasa la rampa del WOD a su tarjeta y la quita del general', () => {
    const warm = (movementId: string, subgroup: string, reps?: string) => ({ block: 'warmup' as const, movementId, subgroup, ...(reps ? { reps } : {}) });
    const session = {
      date: '2026-12-28',
      mesocycleWeek: 1,
      isRestDay: false,
      editedByAthlete: true,
      blocks: [warm('hip-halo', 'Activación'), warm('air-bike', 'Específico del WOD', '2 min'), warm('thruster', 'Específico del WOD', '6 · 4'), { block: 'wod' as const, movementId: 'thruster' }],
    };
    const groups = blockGroupsOf(session);
    expect(groups.map((g) => g.key)).toEqual(['warmup', 'wod-warmup', 'wod']);
    expect(groups[0].results.map((b) => b.movementId)).toEqual(['hip-halo']);
    expect(groups[1].entryIndices).toEqual([1, 2]);
    // Sin WOD ese día no hay tarjeta donde ponerlo: se queda donde estaba.
    expect(blockGroupsOf({ ...session, blocks: session.blocks.slice(0, 3) }).map((g) => g.key)).toEqual(['warmup']);
  });
});
