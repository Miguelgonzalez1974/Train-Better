/**
 * El menú del plan de nutrición de la Temporada 2027, con alimentos del catálogo (mismos gramos que se apuntan en el diario; en crudo).
 * Dos días fuertes que se alternan y uno de descanso; los demás salen de quitar un poco al día A.
 */

import type { CustomMealItem } from '../athlete/types';

export interface MenuTake {
  key: string;
  label: string;
  /** Hora en decimales (13.5 = 13:30). */
  hour: number;
  items: CustomMealItem[];
}

const item = (foodId: string, grams: number): CustomMealItem => ({ foodId, grams });
const take = (key: string, label: string, hour: number, ...items: CustomMealItem[]): MenuTake => ({ key, label, hour, items });

export const STRONG_A: MenuTake[] = [
  take('desayuno', 'Desayuno', 8, item('skyr', 250), item('avena', 60), item('platano', 120), item('frutos-secos', 15)),
  take('comida', 'Comida', 13.5, item('arroz', 90), item('pollo', 140), item('brocoli', 200), item('aceite', 15), item('manzana', 180)),
  take('merienda', 'Merienda', 16, item('pan', 70), item('pavo-fiambre', 60), item('platano', 120)),
  take('cena', 'Cena', 20.5, item('patata', 300), item('merluza', 160), item('ensalada-bolsa', 150), item('aceite', 15), item('pan', 50)),
  take('noche', 'Antes de dormir', 22.5, item('skyr', 200), item('frutos-secos', 10)),
];

export const STRONG_B: MenuTake[] = [
  take('desayuno', 'Desayuno', 8, item('huevos', 150), item('pan', 80), item('leche', 250), item('naranja', 200)),
  take('comida', 'Comida', 13.5, item('pasta', 100), item('ternera', 130), item('tomate', 150), item('aceite', 10), item('manzana', 180)),
  take('merienda', 'Merienda', 16, item('skyr', 250), item('avena', 40), item('miel', 15), item('platano', 120)),
  take('cena', 'Cena', 20.5, item('arroz', 75), item('salmon', 150), item('judias-verdes', 200), item('aceite', 5)),
  take('noche', 'Antes de dormir', 22.5, item('queso-batido', 200)),
];

export const REST: MenuTake[] = [
  take('desayuno', 'Desayuno', 9, item('huevos', 150), item('pan', 60), item('naranja', 200)),
  take('comida', 'Comida', 14, item('lentejas', 200), item('pollo', 100), item('brocoli', 150), item('aceite', 15), item('manzana', 180)),
  take('merienda', 'Merienda', 17.5, item('skyr', 250), item('frutos-secos', 25), item('platano', 120)),
  take('cena', 'Cena', 21, item('salmon', 180), item('patata', 150), item('ensalada-bolsa', 150), item('aceite', 5)),
  take('noche', 'Antes de dormir', 22.5, item('skyr', 200)),
];

/** El miércoles se entrena a las 10:00: batido y plátano después, sin el plátano de la merienda ni la toma de antes de dormir. */
export const AFTER_MORNING_TRAINING: MenuTake = take('post', 'Después de entrenar', 12, item('proteina-polvo', 40), item('platano', 120));
