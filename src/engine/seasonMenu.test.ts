import { describe, expect, it } from 'vitest';
import { FOODS } from '../data/nutrition/foods';
import { dayTarget } from '../features/nutricion/nutritionData';
import { seasonMenuFor, type DayMenu } from './seasonMenu';

const totals = (m: DayMenu) =>
  m.takes.flatMap((t) => t.items).reduce(
    (a, i) => {
      const food = FOODS.find((f) => f.id === i.foodId);
      expect(food, i.foodId).toBeDefined();
      return { p: a.p + (food!.per100.p * i.grams) / 100, c: a.c + (food!.per100.c * i.grams) / 100 };
    },
    { p: 0, c: 0 },
  );

describe('Temporada 2027: el menú de cada día', () => {
  it('cada día se acerca a lo que piden los anillos', () => {
    const days: [string, boolean, ('A' | 'B')?][] = [
      ['2027-01-04', false], ['2027-01-11', false, 'A'], ['2027-01-11', false, 'B'], ['2027-01-13', false], ['2027-01-14', false],
      ['2027-01-16', false], ['2027-01-17', true], ['2027-02-15', false], ['2027-06-22', false, 'B'],
    ];
    for (const [iso, rest, choice] of days) {
      const menu = seasonMenuFor(iso, rest, choice)!;
      const target = dayTarget(rest ? 'descanso' : 'normal', 83, iso);
      const t = totals(menu);
      expect(Math.abs(t.c - target.carbs), `${iso} ${menu.title} hidratos ${Math.round(t.c)} de ${target.carbs}`).toBeLessThanOrEqual(15);
      expect(Math.abs(t.p - target.protein), `${iso} ${menu.title} proteína ${Math.round(t.p)} de ${target.protein}`).toBeLessThanOrEqual(15);
    }
  });

  it('alterna A y B entre semana y deja elegir', () => {
    expect(seasonMenuFor('2027-01-11', false)!.choice).toBe('A');
    expect(seasonMenuFor('2027-01-12', false)!.choice).toBe('B');
    expect(seasonMenuFor('2027-01-12', false, 'A')!.choice).toBe('A');
    expect(seasonMenuFor('2027-01-14', false)!.choice).toBeNull();
  });

  it('el miércoles lleva el batido después de entrenar', () => {
    const takes = seasonMenuFor('2027-01-13', false)!.takes;
    expect(takes.map((t) => t.key)).toEqual(['desayuno', 'post', 'comida', 'merienda', 'cena']);
  });

  it('antes de la temporada se enseña y después ya no', () => {
    expect(seasonMenuFor('2026-12-28', false)!.title).toBe('Día fuerte');
    expect(seasonMenuFor('2027-07-01', false)).toBeNull();
  });
});
