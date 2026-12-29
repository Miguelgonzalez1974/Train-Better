import { describe, expect, it } from 'vitest';
import { STRONG_A, STRONG_B, REST } from '../data/nutrition/seasonMenu';
import { mergeProfile } from '../data/athlete/mergeProfile';
import { DEFAULT_PROFILE } from '../data/athlete/types';
import { makeFoodResolver } from './customFoods';
import { applySwaps, dayMenuView, setMenuChoice, setSwap, swapOptions } from './menuSwaps';

const resolve = makeFoodResolver(undefined);
const green = { foodId: 'judias-verdes', grams: 200 };
const find = (takes: ReturnType<typeof applySwaps>, take: string, planned: string) =>
  takes.find((t) => t.key === take)!.items.find((i) => i.planned.foodId === planned)!;
const swap = (swaps: Parameters<typeof setSwap>[0], to: string, scope: 'day' | 'always', planned = 'judias-verdes', now = 1) =>
  setSwap(swaps, { iso: '2027-01-12', take: 'cena', planned, to, scope, now });

describe('cambiar un alimento del menú', () => {
  it('calcula los gramos igualando lo que importa', () => {
    const grams = (item: { foodId: string; grams: number }, to: string) => swapOptions(item, undefined).find((o) => o.food.id === to)!.grams;
    expect(grams(green, 'brocoli')).toBe(200);
    expect(grams({ foodId: 'arroz', grams: 90 }, 'patata')).toBe(420);
    expect(grams({ foodId: 'merluza', grams: 160 }, 'pollo')).toBe(120);
    expect(grams({ foodId: 'platano', grams: 120 }, 'kiwi')).toBe(150);
    expect(grams({ foodId: 'aceite', grams: 15 }, 'frutos-secos')).toBe(30);
  });

  it('todo lo que sale en los menús se puede cambiar', () => {
    for (const take of [...STRONG_A, ...STRONG_B, ...REST]) for (const item of take.items) expect(swapOptions(item, undefined).length, item.foodId).toBeGreaterThan(1);
  });

  it('primero los parecidos, sin cantidades fuera de lo normal y avisando de la grasa', () => {
    const chicken = swapOptions({ foodId: 'pollo', grams: 140 }, undefined);
    const ids = chicken.map((o) => o.food.id);
    expect(chicken.filter((o) => o.similar).map((o) => o.food.id)).toContain('conejo');
    expect(chicken.filter((o) => o.similar).map((o) => o.food.id)).not.toContain('merluza');
    expect(ids).not.toContain('jamon-serrano');
    expect(swapOptions({ foodId: 'pollo', grams: 140 }, undefined, 'jamon-serrano').map((o) => o.food.id)).toContain('jamon-serrano');
    expect(swapOptions({ foodId: 'arroz', grams: 90 }, undefined).map((o) => o.food.id)).not.toContain('mazorca');
    expect(swapOptions({ foodId: 'merluza', grams: 160 }, undefined).find((o) => o.food.id === 'salmon')!.extraFat).toBeGreaterThan(10);
    for (const option of chicken.slice(1)) expect(option.grams, option.food.id).toBeLessThanOrEqual(option.food.range?.[1] ?? Infinity);
  });

  it('solo hoy cambia ese día; siempre, todos; y elegir lo del plan lo deshace', () => {
    const day = swap(undefined, 'brocoli', 'day');
    expect(find(applySwaps(STRONG_B, day, '2027-01-12', resolve), 'cena', 'judias-verdes').foodId).toBe('brocoli');
    expect(find(applySwaps(STRONG_B, day, '2027-01-19', resolve), 'cena', 'judias-verdes').foodId).toBe('judias-verdes');
    const always = swap(undefined, 'calabacin', 'always');
    expect(find(applySwaps(STRONG_B, always, '2027-03-02', resolve), 'cena', 'judias-verdes').foodId).toBe('calabacin');
    // Con «siempre» puesto, hoy se puede volver a lo del plan sin perderlo.
    const back = swap(always, 'judias-verdes', 'day', 'judias-verdes', 2);
    expect(find(applySwaps(STRONG_B, back, '2027-01-12', resolve), 'cena', 'judias-verdes').foodId).toBe('judias-verdes');
    expect(find(applySwaps(STRONG_B, back, '2027-01-19', resolve), 'cena', 'judias-verdes').foodId).toBe('calabacin');
    const undone = swap(always, 'judias-verdes', 'always', 'judias-verdes', 3);
    expect(find(applySwaps(STRONG_B, undone, '2027-01-19', resolve), 'cena', 'judias-verdes').foodId).toBe('judias-verdes');
  });

  it('un alimento propio vale, y si se borra vuelve lo del plan', () => {
    const custom = [{ id: 'c1', name: 'Mi yogur', proteinPer100: 10, carbsPer100: 4, group: 'Proteína' as const }];
    expect(swapOptions({ foodId: 'skyr', grams: 200 }, custom).find((o) => o.food.id === 'c1')!.grams).toBe(220);
    const swaps = setSwap(undefined, { iso: '2027-01-11', take: 'noche', planned: 'skyr', to: 'c1', scope: 'always', now: 1 });
    expect(find(applySwaps(STRONG_A, swaps, '2027-01-11', makeFoodResolver(custom)), 'noche', 'skyr').foodId).toBe('c1');
    expect(find(applySwaps(STRONG_A, swaps, '2027-01-11', resolve), 'noche', 'skyr').foodId).toBe('skyr');
  });

  it('recuerda la letra elegida cada día y lo apuntado se sigue viendo como se apuntó', () => {
    const monday = '2027-01-11';
    expect(dayMenuView(monday, false, {}, resolve)!.choice).toBe('A');
    const menuSwaps = setMenuChoice(undefined, monday, 'B', 1);
    expect(dayMenuView(monday, false, { menuSwaps }, resolve)!.choice).toBe('B');
    expect(dayMenuView('2027-01-18', false, { menuSwaps }, resolve)!.choice).toBe('A');
    // Desayuno apuntado con el A y después se pasa al B: el desayuno sigue siendo el del A, marcado; el resto, del B.
    const extraFoods = { [monday]: [{ id: dayMenuView(monday, false, {}, resolve)!.takes[0].id, hour: 8, items: [] }] };
    const [breakfast, lunch] = dayMenuView(monday, false, { menuSwaps, extraFoods }, resolve)!.takes;
    expect(breakfast.done).toBe(true);
    expect(breakfast.items[0].foodId).toBe('skyr');
    expect(lunch.done).toBe(false);
    expect(lunch.items[0].foodId).toBe('pasta');
  });

  it('entre móvil y PC se conservan y gana el último', () => {
    const mobile = { ...DEFAULT_PROFILE, nutritionPrefs: { menuSwaps: { '*|judias-verdes': { to: 'brocoli', at: 5 }, '*|arroz': { to: 'patata', at: 1 } } } };
    const pc = { ...DEFAULT_PROFILE, nutritionPrefs: { menuSwaps: { '*|judias-verdes': { to: null, at: 2 }, '*|merluza': { to: 'pollo', at: 3 } } } };
    for (const merged of [mergeProfile(mobile, pc), mergeProfile(pc, mobile)]) {
      expect(merged.nutritionPrefs?.menuSwaps).toEqual({ '*|judias-verdes': { to: 'brocoli', at: 5 }, '*|arroz': { to: 'patata', at: 1 }, '*|merluza': { to: 'pollo', at: 3 } });
    }
  });
});
