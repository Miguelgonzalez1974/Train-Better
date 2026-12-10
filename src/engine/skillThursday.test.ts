import { describe, it, expect } from 'vitest';
import { generateSessionForDate } from './generateSession';
import { skillOfEntries, skillPosition, withSkillMiss } from './skillFocus';
import { consecutiveDates, makeMacro, makeProfile } from './__fixtures';
import type { DailySession } from '../data/athlete/types';

const skillIds = (s: DailySession) => s.blocks.filter((b) => b.block === 'skill').map((b) => b.movementId);
const weeks = (n: 4 | 5 | 6, count = 6) => {
  const profile = makeProfile({ trainingDaysPerWeek: n, macrocycles: [makeMacro({ startDate: '2026-11-02', endDate: '2027-05-30' })] });
  const days = consecutiveDates('2026-11-23', 7 * count).map((d) => ({ d, s: generateSessionForDate(profile, [], d, profile.goals) }));
  return Array.from({ length: count }, (_, i) => days.slice(7 * i, 7 * i + 7));
};

describe('los jueves, handstand walk o muscle-up', () => {
  for (const n of [4, 5, 6] as const) {
    it(`con ${n} días el jueves siempre lleva uno de los dos`, () => {
      for (const week of weeks(n)) expect(skillOfEntries(skillIds(week[3].s)), `${n} días`).not.toBeNull();
    });
  }

  it('con 6 días el jueves es ligero y las dos habilidades tienen al menos un día completo', () => {
    for (const week of weeks(6)) {
      const thursday = week[3].s.blocks.filter((b) => b.block === 'skill');
      expect(thursday).toHaveLength(1);
      expect(thursday[0].notes).toContain('día de recuperación');
      const full = [week[1], week[5]].map((x) => skillOfEntries(skillIds(x.s)));
      expect(new Set(full)).toEqual(new Set(['mu', 'hsw']));
    }
  });

  it('un jueves alterna: no es siempre la misma habilidad', () => {
    expect(new Set(weeks(4).map((w) => skillOfEntries(skillIds(w[3].s))))).toEqual(new Set(['mu', 'hsw']));
  });
});

describe('skill marcado como no hecho', () => {
  // Semana del 23 nov: tipo A (2 de muscle-up, 1 de handstand walk).
  it('si no haces ningún día de una habilidad, esa semana se repite; si haces alguno, cuenta', () => {
    expect(skillPosition(undefined, 'hsw', '2026-11-30').waveWeek).toBe(1);
    const noHsw = withSkillMiss(undefined, '2026-11-26', 'hsw');
    expect(skillPosition(noHsw, 'hsw', '2026-11-30').waveWeek).toBe(0);
    expect(skillPosition(noHsw, 'mu', '2026-11-30').waveWeek).toBe(1);
    const oneMu = withSkillMiss(undefined, '2026-11-23', 'mu');
    expect(skillPosition(oneMu, 'mu', '2026-11-30').waveWeek).toBe(1);
    expect(skillPosition(withSkillMiss(oneMu, '2026-11-27', 'mu'), 'mu', '2026-11-30').waveWeek).toBe(0);
  });

  it('la semana en curso no cambia, y el cambio de paso se retrasa una semana', () => {
    const noHsw = withSkillMiss(undefined, '2026-11-26', 'hsw');
    expect(skillPosition(noHsw, 'hsw', '2026-11-27').waveWeek).toBe(0);
    expect(skillPosition(undefined, 'hsw', '2026-12-21').stepIndex).toBe(1);
    expect(skillPosition(noHsw, 'hsw', '2026-12-21').stepIndex).toBe(0);
    expect(skillPosition(noHsw, 'hsw', '2026-12-28').stepIndex).toBe(1);
  });

  it('se puede desmarcar, y no inventa nada si no había nada apuntado', () => {
    expect(withSkillMiss(undefined, '2026-11-26', null)).toBeUndefined();
    const marked = withSkillMiss(undefined, '2026-11-26', 'hsw');
    expect(withSkillMiss(marked, '2026-11-26', null)?.missed).toEqual({ mu: [], hsw: [] });
  });
});
