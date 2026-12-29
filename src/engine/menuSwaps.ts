/**
 * Cambiar un alimento del menú del plan por otro del mismo tipo, con los gramos ya calculados para que los anillos no se descuadren:
 * los hidratos y la fruta igualan hidratos, la proteína iguala proteína, las grasas igualan grasa y la verdura, el peso.
 * Las cuentas salen siempre del alimento que puso el plan, así que ir y volver no va moviendo los gramos.
 */

import type { CustomFood, CustomMealItem, MenuSwap, NutritionPrefs } from '../data/athlete/types';
import { FOODS, type Food } from '../data/nutrition/foods';
import type { MenuTake } from '../data/nutrition/seasonMenu';
import { customFoodToCatalogFood, type FoodResolver } from './customFoods';
import { addDaysIso } from './periodization';
import { seasonMenuFor, type MenuChoice } from './seasonMenu';

export type SwapScope = 'day' | 'always';

/** Un alimento del menú ya con los cambios puestos; `planned` es lo que decía el plan. */
export interface SwappedItem extends CustomMealItem {
  planned: CustomMealItem;
}
export type SwappedTake = Omit<MenuTake, 'items'> & { items: SwappedItem[] };

/** Cuántos días se guardan los cambios de «solo hoy». */
const KEEP_DAYS = 60;

/** Familias: la del alimento del plan son sus «parecidos», y salen primero; las demás quedan en «Ver más». */
const PROTEIN = [
  ['pollo', 'pavo', 'ternera', 'lomo-cerdo', 'solomillo-cerdo', 'conejo', 'pollo-tiras', 'hamburguesa-pollo'],
  ['merluza', 'dorada', 'salmon', 'atun', 'atun-fresco', 'caballa', 'sepia', 'langostinos', 'mejillones', 'sardinas'],
  ['skyr', 'queso-batido', 'cottage', 'queso-burgos', 'proteina-polvo'],
  ['huevos', 'clara-huevo', 'tofu'],
  ['pavo-fiambre', 'jamon-serrano'],
];
const CARBS = [
  ['arroz', 'arroz-integral', 'pasta', 'pasta-integral', 'cuscus', 'quinoa', 'noquis'],
  ['patata', 'boniato', 'mazorca'],
  ['lentejas', 'garbanzos', 'alubias'],
  ['pan', 'pan-blanco', 'centeno', 'bimbo', 'wasa', 'crackers', 'tortitas', 'galletas'],
  ['avena', 'muesli', 'corn-flakes'],
];
const FRUIT = [
  ['platano', 'manzana', 'pera', 'naranja', 'mandarina', 'kiwi', 'melocoton', 'fresas', 'arandanos', 'cerezas', 'melon', 'sandia', 'pina', 'uvas', 'mango', 'datiles', 'arandanos-secos'],
];
const VEG = [
  ['brocoli', 'judias-verdes', 'calabacin', 'ensalada-bolsa', 'tomate', 'pimiento', 'zanahoria', 'pepino', 'espinacas', 'champinones', 'cebolla', 'coliflor', 'esparragos', 'berenjena', 'remolacha'],
];
const FAT = [['aceite', 'aguacate', 'aceitunas', 'nueces', 'almendras', 'frutos-secos', 'semillas', 'crema-cacahuete']];
const SWEET = [['miel', 'mermelada-light', 'membrillo']];
const MILK = [['leche', 'leche-semi', 'bebida-soja', 'kefir', 'yogur-natural']];

/** Desde cuántos gramos de grasa de más se avisa en un cambio (las cuentas no miran la grasa). */
export const FAT_WARNING = 8;

interface Kind {
  families: string[][];
  /** Qué se iguala al calcular los gramos; `null`: el mismo peso. */
  match: 'p' | 'c' | 'f' | null;
  /** Grupo de los alimentos propios que también valen, y el mínimo por 100 g de lo que se iguala. */
  custom?: { group: CustomFood['group']; min: number };
}

const KINDS: Kind[] = [
  { families: PROTEIN, match: 'p', custom: { group: 'Proteína', min: 5 } },
  { families: CARBS, match: 'c', custom: { group: 'Hidrato', min: 10 } },
  { families: FRUIT, match: 'c', custom: { group: 'Fruta', min: 8 } },
  { families: VEG, match: null, custom: { group: 'Verdura', min: 0 } },
  { families: FAT, match: 'f' },
  { families: SWEET, match: 'c' },
  { families: MILK, match: null },
];

const kindOf = (foodId: string): Kind | undefined => KINDS.find((k) => k.families.some((f) => f.includes(foodId)));

/** Gramos de `to` que equivalen a lo que puso el plan, redondeados a algo que se pueda pesar o contar. */
function gramsFor(planned: CustomMealItem, from: Food, to: Food, match: Kind['match']): number {
  if (planned.foodId === to.id) return planned.grams;
  const raw = match ? (planned.grams * from.per100[match]) / to.per100[match] : planned.grams;
  if (to.unit && to.id !== 'proteina-polvo') return Math.max(1, Math.round(raw / to.unit.grams)) * to.unit.grams;
  const step = raw >= 150 ? 10 : 5;
  return Math.max(5, Math.round(raw / step) * step);
}

export interface SwapOption {
  food: Food;
  grams: number;
  /** De la misma familia que lo del plan (o un alimento propio): sale sin pedir «Ver más». */
  similar: boolean;
  /** Gramos de grasa de más frente a lo del plan. */
  extraFat: number;
}

/**
 * Con qué se puede cambiar un alimento del plan (él mismo incluido, el primero). Vacío si no tiene recambio. No se ofrece lo que pediría una
 * cantidad fuera de lo normal (105 g de jamón serrano por el pollo), salvo `keep`, lo que ya está puesto.
 */
export function swapOptions(planned: CustomMealItem, customFoods: CustomFood[] | undefined, keep?: string): SwapOption[] {
  const kind = kindOf(planned.foodId);
  const from = FOODS.find((f) => f.id === planned.foodId);
  if (!kind || !from) return [];
  const own = kind.families.findIndex((f) => f.includes(planned.foodId));
  const ids = [kind.families[own], ...kind.families.filter((_, i) => i !== own)].flat();
  const catalog = ids.flatMap((id) => FOODS.find((f) => f.id === id) ?? []);
  const custom = kind.custom
    ? (customFoods ?? [])
        .filter((f) => f.group === kind.custom!.group)
        .map(customFoodToCatalogFood)
        .filter((f) => !kind.match || f.per100[kind.match] >= kind.custom!.min)
    : [];
  const mine = new Set(custom.map((f) => f.id));
  const fat = (food: Food, grams: number) => (food.per100.f * grams) / 100;
  return [from, ...custom, ...catalog.filter((f) => f.id !== from.id)]
    .map((food) => {
      const grams = gramsFor(planned, from, food, kind.match);
      return { food, grams, similar: mine.has(food.id) || kind.families[own].includes(food.id), extraFat: Math.round(fat(food, grams) - fat(from, planned.grams)) };
    })
    .filter(({ food, grams }) => food.id === from.id || food.id === keep || mine.has(food.id) || !food.range || grams <= food.range[1]);
}

const dayKey = (iso: string, take: string, foodId: string) => `${iso}|${take}|${foodId}`;
const alwaysKey = (foodId: string) => `*|${foodId}`;

/** Pone los cambios guardados sobre las tomas del plan. El de «solo hoy» manda sobre el de «siempre». */
export function applySwaps(takes: MenuTake[], swaps: Record<string, MenuSwap> | undefined, iso: string, resolve: FoodResolver): SwappedTake[] {
  return takes.map((take) => ({
    ...take,
    items: take.items.map((planned) => {
      const to = swaps?.[dayKey(iso, take.key, planned.foodId)]?.to ?? swaps?.[alwaysKey(planned.foodId)]?.to ?? planned.foodId;
      const from = resolve(planned.foodId);
      const food = resolve(to);
      // Un alimento propio que ya se borró: vuelve lo del plan.
      if (to === planned.foodId || !from || !food) return { ...planned, planned };
      return { foodId: to, grams: gramsFor(planned, from, food, kindOf(planned.foodId)?.match ?? null), planned };
    }),
  }));
}

/** Guarda un cambio. Elegir lo que decía el plan lo deshace. */
export function setSwap(
  swaps: Record<string, MenuSwap> | undefined,
  { iso, take, planned, to, scope, now }: { iso: string; take: string; planned: string; to: string; scope: SwapScope; now: number },
): Record<string, MenuSwap> {
  const oldest = addDaysIso(iso, -KEEP_DAYS);
  const next = Object.fromEntries(Object.entries(swaps ?? {}).filter(([key]) => key.startsWith('*') || key >= oldest));
  const today = dayKey(iso, take, planned);
  const always = alwaysKey(planned);
  if (scope === 'always') {
    next[always] = { to: to === planned ? null : to, at: now };
    if (next[today]?.to) next[today] = { to: null, at: now };
  } else {
    next[today] = { to: to === (next[always]?.to ?? planned) ? null : to, at: now };
  }
  return next;
}

// ---------- El menú que se ve un día ----------

const choiceKey = (iso: string) => `${iso}|menu`;

/** Guarda qué menú (A o B) se ha elegido ese día. */
export function setMenuChoice(swaps: Record<string, MenuSwap> | undefined, iso: string, choice: MenuChoice, now: number): Record<string, MenuSwap> {
  return { ...swaps, [choiceKey(iso)]: { to: choice, at: now } };
}

/** Con qué id se apunta una toma en el diario: las del B llevan su letra, para no confundirlas con las del A. */
const entryId = (iso: string, take: string, choice: MenuChoice | null) => `menu-${iso}-${take}${choice === 'B' ? '-B' : ''}`;

export interface ShownTake extends SwappedTake {
  id: string;
  done: boolean;
}

/**
 * El menú de un día tal como se enseña: la letra elegida y los alimentos cambiados. Una toma ya apuntada se sigue viendo como se apuntó,
 * aunque después se cambie de letra, así no sale marcado un menú que no es el que se comió (ni se apunta dos veces).
 */
export function dayMenuView(iso: string, rest: boolean, prefs: NutritionPrefs, resolve: FoodResolver): { title: string; choice: MenuChoice | null; takes: ShownTake[] } | null {
  const picked = prefs.menuSwaps?.[choiceKey(iso)]?.to;
  const menu = seasonMenuFor(iso, rest, picked === 'A' || picked === 'B' ? picked : undefined);
  if (!menu) return null;
  const logged = new Set((prefs.extraFoods?.[iso] ?? []).map((e) => e.id));
  const otherChoice: MenuChoice = menu.choice === 'A' ? 'B' : 'A';
  const other = menu.choice ? seasonMenuFor(iso, rest, otherChoice) : null;
  const takes = menu.takes.map((take) => {
    let shown = take;
    let id = entryId(iso, take.key, menu.choice);
    const twin = other?.takes.find((t) => t.key === take.key);
    if (!logged.has(id) && twin && logged.has(entryId(iso, take.key, otherChoice))) {
      shown = twin;
      id = entryId(iso, take.key, otherChoice);
    }
    return { ...applySwaps([shown], prefs.menuSwaps, iso, resolve)[0], id, done: logged.has(id) };
  });
  return { title: menu.title, choice: menu.choice, takes };
}
