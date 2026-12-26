import { useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import type { CustomMealItem, NutritionPrefs } from '../../data/athlete/types';
import type { Food } from '../../data/nutrition/foods';
import { makeFoodResolver } from '../../engine/customFoods';
import { applySwaps, setSwap, swapOptions, type SwappedItem, type SwappedTake, type SwapScope } from '../../engine/menuSwaps';
import { seasonMenuFor, type MenuChoice } from '../../engine/seasonMenu';
import { TEMPORADA_START } from '../../engine/temporada2027';
import { Modal } from '../shell/Modal';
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

function itemText({ grams }: CustomMealItem, food: Food | undefined): string {
  if (!food) return '';
  const foodId = food.id;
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
  /** El alimento que se está cambiando: la toma y la posición dentro de ella. */
  const [editing, setEditing] = useState<{ take: string; index: number } | null>(null);
  const [scope, setScope] = useState<SwapScope>('day');
  const menu = seasonMenuFor(iso, rest, picked?.iso === iso ? picked.choice : undefined);
  if (!menu) return null;
  const resolve = makeFoodResolver(prefs.customFoods);
  const takes = applySwaps(menu.takes, prefs.menuSwaps, iso, resolve);
  const logged = new Set((prefs.extraFoods?.[iso] ?? []).map((e) => e.id));
  const editTake = takes.find((t) => t.key === editing?.take);
  const editItem = editTake?.items[editing?.index ?? -1];
  const today = iso === todayIso;

  function toggle(t: SwappedTake) {
    const id = `menu-${iso}-${t.key}`;
    const items = t.items.map(({ foodId, grams }) => ({ foodId, grams }));
    updatePrefs((p) => (logged.has(id) ? withoutExtra(p, iso, id) : withExtra(p, iso, { id, hour: t.hour, items })));
  }

  /** Guarda el cambio y lo pone también en las tomas de ese día que ya estuvieran apuntadas. */
  function choose(take: string, item: SwappedItem, to: string) {
    updatePrefs((p) => {
      const menuSwaps = setSwap(p.menuSwaps, { iso, take, planned: item.planned.foodId, to, scope, now: Date.now() });
      const before = applySwaps(menu!.takes, p.menuSwaps, iso, resolve);
      const after = applySwaps(menu!.takes, menuSwaps, iso, resolve);
      const entries = (p.extraFoods?.[iso] ?? []).map((entry) => {
        const t = before.findIndex((x) => entry.id === `menu-${iso}-${x.key}`);
        if (t < 0) return entry;
        const items = entry.items.map((it) => {
          const i = before[t].items.findIndex((x) => x.foodId === it.foodId);
          const next = after[t].items[i];
          return next && next.foodId !== it.foodId ? { foodId: next.foodId, grams: next.grams } : it;
        });
        return { ...entry, items };
      });
      return { ...p, menuSwaps, ...(p.extraFoods?.[iso] ? { extraFoods: { ...p.extraFoods, [iso]: entries } } : {}) };
    });
    setEditing(null);
  }

  return (
    <section className="rounded-2xl bg-white/[0.045] px-4 py-4" aria-label="Menú del plan" data-testid="season-menu">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-white">{iso === todayIso ? 'Menú de hoy' : 'Menú del día'}</h2>
          <p className="text-xs text-neutral-400">{menu.title} · toca un alimento para cambiarlo</p>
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
        {takes.map((t) => {
          const done = logged.has(`menu-${iso}-${t.key}`);
          return (
            <li key={t.key} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white">
                  {t.label} <span className="num font-normal text-neutral-500">{hourLabel(t.hour)}</span>
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {t.items.map((it, index) => {
                    const text = itemText(it, resolve(it.foodId));
                    const swapped = it.foodId !== it.planned.foodId;
                    const chip = `rounded-lg px-2 py-1 text-left text-[13px] leading-snug ${swapped ? 'bg-brand-gold/15 text-brand-gold' : 'bg-white/[0.06] text-neutral-200'}`;
                    return swapOptions(it.planned, prefs.customFoods).length > 1 ? (
                      <button
                        key={it.planned.foodId}
                        onClick={() => {
                          setScope('day');
                          setEditing({ take: t.key, index });
                        }}
                        aria-label={`Cambiar ${text}`}
                        className={`${chip} transition-colors hover:bg-white/10`}
                      >
                        {text}
                      </button>
                    ) : (
                      <span key={it.planned.foodId} className={chip}>
                        {text}
                      </span>
                    );
                  })}
                </div>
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

      {editTake && editItem && (
        <Modal open onClose={() => setEditing(null)} title={`Cambiar · ${editTake.label.toLowerCase()}`}>
          <div className="flex gap-0.5 rounded-lg bg-white/5 p-0.5" role="group" aria-label="Para cuándo">
            {(['day', 'always'] as const).map((s) => (
              <button
                key={s}
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className={`flex-1 rounded-md py-2 text-xs font-bold transition-colors ${scope === s ? 'bg-white/10 text-white' : 'text-neutral-500'}`}
              >
                {s === 'day' ? (today ? 'Solo hoy' : 'Solo ese día') : 'Siempre'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-snug text-neutral-500">Los gramos ya van calculados para que te salgan las mismas cuentas.</p>
          <ul className="mt-2 max-h-[55vh] divide-y divide-white/10 overflow-y-auto pr-3">
            {swapOptions(editItem.planned, prefs.customFoods).map(({ food, grams }) => {
              const current = food.id === editItem.foodId;
              return (
                <li key={food.id}>
                  <button
                    onClick={() => choose(editTake.key, editItem, food.id)}
                    aria-pressed={current}
                    className="flex w-full items-center gap-3 py-2.5 text-left"
                  >
                    <span className={`min-w-0 flex-1 text-sm ${current ? 'font-bold text-emerald-300' : 'text-neutral-100'}`}>
                      {itemText({ foodId: food.id, grams }, food)}
                      {food.id === editItem.planned.foodId && <span className="ml-1.5 text-[11px] font-normal text-neutral-500">lo del plan</span>}
                    </span>
                    <span className="num shrink-0 text-[11px] text-neutral-500">
                      {Math.round((food.per100.p * grams) / 100)} P · {Math.round((food.per100.c * grams) / 100)} H
                    </span>
                    {current && <Check size={15} strokeWidth={3} className="shrink-0 text-emerald-300" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Modal>
      )}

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
