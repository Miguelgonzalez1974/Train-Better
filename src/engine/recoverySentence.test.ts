import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { recoverySentence } from './heartRecovery';

const rec = (over: Partial<WodHeartRecord>): WodHeartRecord => ({ date: '2026-12-09', startedAt: 1000, updatedAt: 1000, durationSec: 600, coveredSec: 600, avg: 150, max: 175, sustainedMax: 172, zones: [0, 0, 0, 0, 0], maxRef: 188, rest: 55, ...over });
// Baja de 130 a 69 en 3 minutos (36 lecturas de 5 s) y sigue bajando despacio.
const after = Array.from({ length: 61 }, (_, i) => (i <= 36 ? Math.round(130 - (61 / 36) * i) : Math.max(50, 69 - (i - 36))));
const today = rec({ after, recovery: 20 });

describe('la frase de recuperación del pulso', () => {
  it('sin nada medido no dice nada', () => {
    expect(recoverySentence(undefined, '2026-12-09')).toBeNull();
    expect(recoverySentence([rec({})], '2026-12-09')).toBeNull();
    expect(recoverySentence([rec({ after, recovery: 20, deleted: true })], '2026-12-09')).toBeNull();
    expect(recoverySentence([today], '2026-12-08')).toBeNull();
  });

  it('sin media que destacar, cuenta un dato distinto según el día', () => {
    const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    const phrases = new Set(days.map((d) => recoverySentence([{ ...today, date: d }], d)));
    expect(phrases.size).toBe(3);
    const all = [...phrases].join(' | ');
    expect(all).toContain('Recuperas el 81 % a los 3 min (de 130 a 69 pulsaciones).');
    expect(all).toContain('Tu pulso volvió a la normalidad (75) a los 2:45.');
    expect(all).toContain('Bajaste 20 pulsaciones en el primer minuto: recuperación buena.');
  });

  it('la misma frase el mismo día (no cambia al refrescar)', () => {
    expect(recoverySentence([today], '2026-12-09')).toBe(recoverySentence([today], '2026-12-09'));
  });

  it('con media, destaca si hoy recuperas bastante mejor o peor', () => {
    const before = [1, 2, 3].map((i) => rec({ date: `2026-12-0${i}`, startedAt: i, recovery: 20 }));
    expect(recoverySentence([...before, rec({ ...today, recovery: 30, startedAt: 2000 })], '2026-12-09')).toBe('Hoy recuperas mejor de lo habitual: bajaste 30 pulsaciones en 1 min, 10 más que tu media.');
    expect(recoverySentence([...before, rec({ after: undefined, recovery: 12, startedAt: 2000 })], '2026-12-09')).toBe('Hoy recuperas más despacio de lo habitual: bajaste 12 en 1 min, 8 menos que tu media.');
  });

  it('sin curva pero con la cifra de 1 minuto, dice solo esa', () => {
    expect(recoverySentence([rec({ recovery: 24 })], '2026-12-09')).toBe('Bajaste 24 pulsaciones en el primer minuto: recuperación buena.');
  });
});
