/**
 * Qué menú del plan toca un día. Sigue los mismos días que los anillos (`seasonCarbsPerKg`): fuerte, sábado, jueves, descanso, test (más
 * hidratos, sin déficit) y descarga (como un sábado). Antes de la temporada se enseña igual, para ir conociéndolo.
 */

import { AFTER_MORNING_TRAINING, REST, STRONG_A, STRONG_B, type MenuTake } from '../data/nutrition/seasonMenu';
import { TEMPORADA_END, TEMPORADA_START, TEMPORADA_WEEKS } from './temporada2027';

export type MenuChoice = 'A' | 'B';

export interface DayMenu {
  title: string;
  /** El menú que se está viendo en un día fuerte (se puede cambiar); `null` si ese día no hay dos. */
  choice: MenuChoice | null;
  takes: MenuTake[];
}

const DAY_MS = 86_400_000;
const without = (takes: MenuTake[], key: string, foodId: string): MenuTake[] =>
  takes.map((t) => (t.key === key ? { ...t, items: t.items.filter((i) => i.foodId !== foodId) } : t));
const grams = (takes: MenuTake[], key: string, foodId: string, value: (g: number) => number): MenuTake[] =>
  takes.map((t) => (t.key === key ? { ...t, items: t.items.map((i) => (i.foodId === foodId ? { ...i, grams: value(i.grams) } : i)) } : t));

/** El día A con lo que se quita el sábado (y el jueves, algo más). */
const saturday = (): MenuTake[] => without(without(STRONG_A, 'cena', 'pan'), 'merienda', 'platano');
const thursday = (): MenuTake[] => grams(grams(saturday(), 'comida', 'arroz', () => 70), 'merienda', 'pan', () => 40);

/** El menú de un día; `null` pasada la temporada. `rest`: ese día no se entrena. */
export function seasonMenuFor(iso: string, rest: boolean, preferred?: MenuChoice): DayMenu | null {
  if (iso > TEMPORADA_END) return null;
  if (rest) return { title: 'Descanso', choice: null, takes: REST };
  const date = new Date(`${iso}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7; // lunes = 0
  const week = iso >= TEMPORADA_START ? TEMPORADA_WEEKS[Math.floor((date.getTime() - Date.parse(`${TEMPORADA_START}T12:00:00Z`)) / DAY_MS / 7)] : undefined;
  const test = week?.block === 'tests';

  if (!test) {
    if (weekday === 3 || weekday === 6) return { title: 'Jueves suave', choice: null, takes: thursday() };
    if (weekday === 5) return { title: 'Sábado', choice: null, takes: saturday() };
  }

  const wednesday = weekday === 2;
  const soft = !test && Boolean(week?.soft);
  const choice: MenuChoice | null = wednesday || soft ? null : (preferred ?? (weekday === 1 || weekday === 4 ? 'B' : 'A'));
  let takes = soft ? saturday() : choice === 'B' ? STRONG_B : STRONG_A;
  if (test) takes = choice === 'B' ? grams(takes, 'comida', 'pasta', (g) => g + 65) : grams(takes, 'comida', 'arroz', (g) => g + 60);
  if (wednesday) {
    takes = [...without(takes, 'merienda', 'platano').filter((t) => t.key !== 'noche'), AFTER_MORNING_TRAINING]
      .map((t) => (t.key === 'comida' ? { ...t, hour: 14 } : t.key === 'merienda' ? { ...t, hour: 17.5 } : t.key === 'cena' ? { ...t, hour: 21 } : t))
      .sort((a, b) => a.hour - b.hour);
  }
  const title = test ? 'Día de test' : soft ? 'Descarga' : wednesday ? 'Miércoles, por la mañana' : 'Día fuerte';
  return { title, choice, takes };
}
