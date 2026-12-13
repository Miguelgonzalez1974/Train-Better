import { describe, expect, it } from 'vitest';
import type { AthleteProfile, Goal } from '../data/athlete/types';
import { generateSessionForDate } from './generateSession';
import { isTrackedSkillEntries, skillPosition, skillResultKey, treeAdjustment, withSkillResult, type SkillFocusSettings, type SkillOutcome } from './skillFocus';

const base = (step = 0): SkillFocusSettings => ({ mu: { step, since: '2026-11-23' } });
const withResults = (results: [string, SkillOutcome][], step = 0): SkillFocusSettings => ({
  ...base(step),
  results: { mu: results.map(([date, outcome]) => ({ date, outcome })) },
});

describe('el paso del skill responde a cómo salió', () => {
  it('sin resultados manda solo el calendario', () => {
    const pos = skillPosition(base(), 'mu', '2026-12-21');
    expect(pos.stepIndex).toBe(1);
    expect(pos.waveWeek).toBe(0);
  });

  it('un «no salió» en la semana de test repite la ola', () => {
    const settings = withResults([['2026-12-15', 'no']]);
    const pos = skillPosition(settings, 'mu', '2026-12-21');
    expect(pos.stepIndex).toBe(0);
    expect(pos.waveWeek).toBe(0);
  });

  it('un test limpio deja subir el paso como siempre', () => {
    const settings = withResults([['2026-12-15', 'limpio']]);
    expect(skillPosition(settings, 'mu', '2026-12-21').stepIndex).toBe(1);
  });

  it('tres semanas limpias seguidas suben antes de acabar la ola', () => {
    const settings = withResults([['2026-11-24', 'limpio'], ['2026-12-01', 'limpio'], ['2026-12-08', 'limpio']]);
    const pos = skillPosition(settings, 'mu', '2026-12-15');
    expect(pos.stepIndex).toBe(1);
    expect(pos.waveWeek).toBe(0);
  });

  it('una semana «justa» corta la racha de limpias', () => {
    const settings = withResults([['2026-11-24', 'limpio'], ['2026-12-01', 'limpio'], ['2026-12-08', 'justo'], ['2026-12-15', 'limpio']]);
    expect(skillPosition(settings, 'mu', '2026-12-15').stepIndex).toBe(0);
  });

  it('dos semanas seguidas sin salir bajan un paso', () => {
    const settings = withResults([['2026-11-24', 'no'], ['2026-12-01', 'no']], 2);
    const pos = skillPosition(settings, 'mu', '2026-12-08');
    expect(pos.stepIndex).toBe(1);
    expect(pos.waveWeek).toBe(0);
  });

  it('no baja del primer paso', () => {
    const settings = withResults([['2026-11-24', 'no'], ['2026-12-01', 'no']], 0);
    expect(skillPosition(settings, 'mu', '2026-12-08').stepIndex).toBe(0);
  });

  it('la semana en curso no cuenta hasta que acaba', () => {
    const settings = withResults([['2026-11-24', 'no'], ['2026-12-01', 'no']], 2);
    expect(skillPosition(settings, 'mu', '2026-12-04').stepIndex).toBe(2);
  });
});

describe('withSkillResult', () => {
  it('apunta, reemplaza y borra el resultado de un día', () => {
    const a = withSkillResult(undefined, '2026-12-10', 'mu', 'limpio');
    expect(a?.results?.mu).toEqual([{ date: '2026-12-10', outcome: 'limpio' }]);
    const b = withSkillResult(a, '2026-12-10', 'mu', 'no');
    expect(b?.results?.mu).toEqual([{ date: '2026-12-10', outcome: 'no' }]);
    const c = withSkillResult(b, '2026-12-10', null, null);
    expect(c?.results?.mu).toEqual([]);
  });

  it('no toca nada si no hay resultado que apuntar ni que borrar', () => {
    const s = base();
    expect(withSkillResult(s, '2026-12-10', 'mu', null)).toBe(s);
  });
});

describe('árboles de gimnásticos', () => {
  const r = (date: string, outcome: SkillOutcome) => ({ date, outcome });

  it('treeAdjustment: tres limpias suben un escalón, dos fallidas bajan uno y lo que no salió no cuenta como práctica', () => {
    const up = treeAdjustment([r('2026-10-02', 'limpio'), r('2026-10-09', 'limpio'), r('2026-10-16', 'limpio')], '2026-10-01', '2026-10-30');
    expect(up).toEqual({ offset: 1, failed: 0 });
    const down = treeAdjustment([r('2026-10-02', 'no'), r('2026-10-09', 'no')], '2026-10-01', '2026-10-30');
    expect(down).toEqual({ offset: -1, failed: 2 });
    expect(treeAdjustment(undefined, '2026-10-01', '2026-10-30')).toEqual({ offset: 0, failed: 0 });
  });

  it('skillResultKey: el árbol manda fuera de los jueves; los jueves y los objetivos del foco, mu o hsw', () => {
    const goals = [{ id: 'g', type: 'mejorar-gimnasticos', emphasis: 'moderado', createdAt: '2026-10-01', movementId: 'strict-pull-up', targetDate: '2026-12-31' }] as Goal[];
    expect(skillResultKey(['banded-pull-up'], goals, '2026-12-08')).toBe('strict-pull-up');
    // Jueves 10 dic: es del foco aunque haya objetivo de dominadas.
    expect(skillResultKey(['handstand-hold'], goals, '2026-12-10')).toBe('hsw');
    expect(skillResultKey(['handstand-hold'], [], '2026-12-08')).toBe('hsw');
    expect(skillResultKey(['double-under-practice'], [], '2026-12-08')).toBeNull();
  });

  it('isTrackedSkillEntries: pasos de árbol y del foco sí; un skill suelto no', () => {
    expect(isTrackedSkillEntries(['negative-pull-up'])).toBe(true);
    expect(isTrackedSkillEntries(['wall-walk'])).toBe(true);
    expect(isTrackedSkillEntries(['l-sit-progression'])).toBe(false);
  });

  it('dos semanas sin salir hacen que el árbol programe un escalón más fácil', () => {
    const goals = [{ id: 'g', type: 'mejorar-gimnasticos', emphasis: 'moderado', createdAt: '2026-10-01', movementId: 'strict-pull-up', targetDate: '2026-12-31' }] as Goal[];
    const profile = { prs: { clean: 85, snatch: 50, deadlift: 160, backSquat: 120, benchPress: 100, frontSquat: 95, strictPress: 60, cleanAndJerk: 70 }, variantPrs: {}, strengthPrograms: [], painFlags: [], trainingDaysPerWeek: 6, goals, onboardedAt: '2026-10-01T00:00:00.000Z', macrocycles: [{ id: 'm', label: 'Otoño', startDate: '2026-09-28', endDate: '2027-03-01' }] } as unknown as AthleteProfile;
    const stepsOf = (p: AthleteProfile) => {
      const ids: string[] = [];
      for (let day = 14; day <= 19; day++) {
        const s = generateSessionForDate(p, [], new Date(`2026-12-${day}T12:00:00`), goals);
        for (const b of s.blocks) if (b.block === 'skill') ids.push(b.movementId);
      }
      return ids;
    };
    const normal = stepsOf(profile);
    const failing = stepsOf({ ...profile, skillFocus: { results: { 'strict-pull-up': [r('2026-11-27', 'no'), r('2026-12-04', 'no')] } } });
    const order = ['dead-hang', 'scapular-pull-up', 'banded-pull-up', 'negative-pull-up', 'strict-pull-up'];
    // El primer movimiento del bloque es el escalón de hoy (el segundo, su vecino).
    expect(normal.length).toBeGreaterThan(0);
    expect(order.indexOf(failing[0])).toBeLessThan(order.indexOf(normal[0]));
  });
});
