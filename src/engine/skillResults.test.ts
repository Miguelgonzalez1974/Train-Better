import { describe, expect, it } from 'vitest';
import { skillPosition, withSkillResult, type SkillFocusSettings, type SkillOutcome } from './skillFocus';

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
