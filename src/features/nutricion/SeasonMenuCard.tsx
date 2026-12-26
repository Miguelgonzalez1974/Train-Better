import { useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import type { CustomMealItem, NutritionPrefs } from '../../data/athlete/types';
import { FOODS } from '../../data/nutrition/foods';
import { seasonMenuFor, type MenuChoice } from '../../engine/seasonMenu';
import { TEMPORADA_START } from '../../engine/temporada2027';
import type { MenuTake } from '../../data/nutrition/seasonMenu';
import { withExtra, withoutExtra } from './nutritionData';

/** Nombres cortos para leer el menú; el resto, el del catálogo en minúscula. */
const SHORT: Record<string, string> = {
  skyr: 'skyr',
  'queso-batido': 'queso batido 0 %',
  'frutos-secos': 'frutos secos',
  pollo: 'pollo',
  ternera: 'ternera magra',
  merluza: 'merluza',
  'pavo-fiambre': 'pavo en lonchas',
  'ensalada-bolsa': 'ensalada',
  aceite: 'aceite',
  avena: 'avena',
};

function itemText({ foodId, grams }: CustomMealItem): string {
  const food = FOODS.find((f) => f.id === foodId);
  if (!food) return '';
  if (food.unit && foodId !== 'proteina-polvo' && grams % food.unit.grams === 0) {
    const n = grams / food.unit.grams;
    return `${n} ${n === 1 ? food.unit.singular : food.unit.plural}`;
  }
  return `${grams} ${food.liquid || foodId === 'aceite' ? 'ml' : 'g'} de ${SHORT[foodId] ?? food.name.toLowerCase()}`;
}

const hourLabel = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

/** El menú del plan para el día que se mira: cada toma se apunta en el diario de un toque (y se quita igual). */
export function SeasonMenuCard({
  iso,
  todayIso,
  rest,
  prefs,
  updatePrefs,
}: {
  iso: string;
  todayIso: string;
  rest: boolean;
  prefs: NutritionPrefs;
  updatePrefs: (change: (p: NutritionPrefs) => NutritionPrefs) => void;
}) {
  const [picked, setPicked] = useState<{ iso: string; choice: MenuChoice } | null>(null);
  const menu = seasonMenuFor(iso, rest, picked?.iso === iso ? picked.choice : undefined);
  if (!menu) return null;
  const logged = new Set((prefs.extraFoods?.[iso] ?? []).map((e) => e.id));

  function toggle(t: MenuTake) {
    const id = `menu-${iso}-${t.key}`;
    updatePrefs((p) => (logged.has(id) ? withoutExtra(p, iso, id) : withExtra(p, iso, { id, hour: t.hour, items: t.items })));
  }

  return (
    <section className="rounded-2xl bg-white/[0.045] px-4 py-4" aria-label="Menú del plan" data-testid="season-menu">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-white">{iso === todayIso ? 'Menú de hoy' : 'Menú del día'}</h2>
          <p className="text-xs text-neutral-400">{menu.title}</p>
        </div>
        {menu.choice && (
          <div className="flex gap-0.5 rounded-lg bg-white/5 p-0.5" role="group" aria-label="Menú A o B">
            {(['A', 'B'] as const).map((c) => (
              <button
                key={c}
                aria-pressed={menu.choice === c}
                onClick={() => setPicked({ iso, choice: c })}
                className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${menu.choice === c ? 'bg-white/10 text-white' : 'text-neutral-500'}`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
      {iso < TEMPORADA_START && <p className="mt-1.5 text-xs leading-snug text-neutral-500">El plan empieza el 4 de enero; hasta entonces los anillos siguen como antes.</p>}

      <ul className="mt-2 divide-y divide-white/10">
        {menu.takes.map((t) => {
          const done = logged.has(`menu-${iso}-${t.key}`);
          return (
            <li key={t.key} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white">
                  {t.label} <span className="num font-normal text-neutral-500">{hourLabel(t.hour)}</span>
                </p>
                <p className="mt-0.5 text-[13px] leading-snug text-neutral-300">{t.items.map(itemText).join(' · ')}</p>
              </div>
              <button
                onClick={() => toggle(t)}
                aria-pressed={done}
                aria-label={done ? `Quitar ${t.label} de lo comido` : `Apuntar ${t.label}`}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${done ? 'border-transparent bg-emerald-400 text-black' : 'border-white/20 text-neutral-300'}`}
              >
                {done ? <Check size={17} strokeWidth={3} aria-hidden /> : <Plus size={17} strokeWidth={2.5} aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>

      <details className="group border-t border-white/10 pt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-xs font-bold text-neutral-400">
          Cambios y proteína en polvo
          <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <ul className="mt-1 flex flex-col gap-1.5 text-[13px] leading-snug text-neutral-300">
          <li>Los pesos son en crudo y las legumbres, de bote. La verdura, la que quieras.</li>
          <li><b className="text-white">40 g de hidratos:</b> 50 g de arroz o pasta, 230 g de patata, 100 g de pan integral o 60 g de avena.</li>
          <li><b className="text-white">30 g de proteína:</b> 130 g de pollo o pavo, 170 g de pescado blanco, 150 g de ternera o salmón, 300 g de skyr o 40 g de proteína en polvo.</li>
          <li><b className="text-white">Batido:</b> ocupa una toma (merienda o antes de dormir), no se suma.</li>
        </ul>
      </details>
    </section>
  );
}
