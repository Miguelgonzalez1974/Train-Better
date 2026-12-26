import { describe, it, expect } from 'vitest';
import { customFoodByBarcode, dayTarget, eatenFor, withCustomFood, withEditedCustomFood, withExtra, withExtraItemGrams } from './nutritionData';
import { nutritionForDay } from '../../engine/nutritionPlan';
import type { NutritionPrefs } from '../../data/athlete/types';

const ISO = '2026-10-15';

describe('diario: apuntes del día', () => {
  it('cambia la cantidad de un alimento de un apunte sin tocar el resto', () => {
    let prefs: NutritionPrefs = withExtra({}, ISO, {
      id: 'extra1',
      hour: 9,
      items: [
        { foodId: 'huevos', grams: 110 },
        { foodId: 'tortitas', grams: 30 },
      ],
    });
    prefs = withExtraItemGrams(prefs, ISO, 'extra1', 1, 60);
    expect(prefs.extraFoods?.[ISO]?.[0].items).toEqual([
      { foodId: 'huevos', grams: 110 },
      { foodId: 'tortitas', grams: 60 },
    ]);
  });

  it('suma la proteína y los hidratos de todos los apuntes del día, también los de alimentos propios', () => {
    expect(eatenFor(undefined, ISO)).toEqual({ count: 0, protein: 0, carbs: 0 });
    const prefs: NutritionPrefs = {
      customFoods: [{ id: 'custom1', name: 'Batido', proteinPer100: 30, carbsPer100: 10, group: 'Proteína' }],
      extraFoods: {
        [ISO]: [
          { id: 'a', hour: 9, items: [{ foodId: 'custom1', grams: 100 }] },
          { id: 'b', hour: 13, items: [{ foodId: 'custom1', grams: 200 }] },
        ],
      },
    };
    expect(eatenFor(prefs, ISO)).toEqual({ count: 2, protein: 90, carbs: 30 });
    expect(eatenFor(prefs, '2026-10-16').count).toBe(0);
  });
});

describe('objetivo del día', () => {
  it('es el punto medio del rango de proteína y de hidratos del tipo de día', () => {
    const n = nutritionForDay('normal', 82);
    expect(dayTarget('normal', 82, '2026-12-01')).toEqual({
      protein: Math.round((n.proteinG.min + n.proteinG.max) / 2),
      carbs: Math.round((n.carbsG.min + n.carbsG.max) / 2),
    });
    expect(dayTarget('alto', 82, '2026-12-01').carbs).toBeGreaterThan(dayTarget('descanso', 82, '2026-12-01').carbs);
  });
});


describe('biblioteca de alimentos (productos escaneados)', () => {
  const food = { id: 'c1', name: 'Tortitas', proteinPer100: 8, carbsPer100: 81, group: 'Hidrato' as const, barcode: '0000000000017' };

  it('un producto guardado se encuentra por su codigo', () => {
    const prefs = withCustomFood({}, food);
    expect(customFoodByBarcode(prefs, '0000000000017')?.id).toBe('c1');
    expect(customFoodByBarcode(prefs, '123')).toBeUndefined();
  });

  it('se corrige el nombre y los valores sin perder el codigo, y no se deja un nombre vacio ni valores negativos', () => {
    const prefs = withEditedCustomFood(withCustomFood({}, food), 'c1', { name: '  Tortitas de arroz ', proteinPer100: 7.5, carbsPer100: -3 });
    expect(prefs.customFoods?.[0]).toMatchObject({ name: 'Tortitas de arroz', proteinPer100: 7.5, carbsPer100: 0, barcode: '0000000000017' });
    expect(withEditedCustomFood(prefs, 'c1', { name: '   ' }).customFoods?.[0].name).toBe('Tortitas de arroz');
    expect(withEditedCustomFood(prefs, 'otro', { name: 'X' })).toEqual(prefs);
  });
});

describe('momentos del día y cobertura', () => {
  it('agrupa por la hora del apunte', async () => {
    const { mealMomentOf, hourText } = await import('./nutritionData');
    expect([8.5, 11, 14, 18, 21.5].map(mealMomentOf)).toEqual(['desayuno', 'media-manana', 'comida', 'merienda', 'cena']);
    expect(hourText(8.5)).toBe('08:30');
    expect(hourText(13.999)).toBe('14:00');
  });

  it('la cobertura es la media con tope y cubierto pide el 90 % de los dos', async () => {
    const { dayCoverage } = await import('./nutritionData');
    expect(dayCoverage({ protein: 0, carbs: 0 }, { protein: 160, carbs: 280 })).toEqual({ ratio: 0, covered: false });
    expect(dayCoverage({ protein: 80, carbs: 280 }, { protein: 160, carbs: 280 }).ratio).toBeCloseTo(0.75);
    expect(dayCoverage({ protein: 200, carbs: 260 }, { protein: 160, carbs: 280 }).covered).toBe(true);
    expect(dayCoverage({ protein: 200, carbs: 200 }, { protein: 160, carbs: 280 }).covered).toBe(false);
  });
});

describe('objetivos dentro de la Temporada 2027', () => {
  const carbs = (iso: string, type: 'normal' | 'descanso' = 'normal') => dayTarget(type, 83, iso).carbs;

  it('van por el día de la semana, como el plan de nutrición', () => {
    expect(carbs('2027-01-11')).toBe(330); // lunes
    expect(carbs('2027-01-16')).toBe(280); // sábado
    expect(carbs('2027-01-14')).toBe(250); // jueves
    expect(carbs('2027-01-17', 'descanso')).toBe(200); // domingo
    expect(dayTarget('normal', 83, '2027-01-11').protein).toBe(168);
  });

  it('sin déficit en los test y menos en las descargas', () => {
    expect(carbs('2027-01-04')).toBe(380);
    expect(carbs('2027-06-21')).toBe(380);
    expect(carbs('2027-02-15')).toBe(280); // lunes de descarga
  });

  it('fuera de la temporada no cambia nada', () => {
    expect(carbs('2026-12-28')).toBe(carbs('2027-07-05'));
    expect(carbs('2026-12-28')).not.toBe(330);
  });
});
