import { useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import type { CustomMealItem, NutritionPrefs } from '../../data/athlete/types';
import type { Food } from '../../data/nutrition/foods';
import { makeFoodResolver } from '../../engine/customFoods';
import { dayMenuView, FAT_WARNING, setMenuChoice, setSwap, swapOptions, type ShownTake, type SwapOption, type SwappedItem, type SwapScope } from '../../engine/menuSwaps';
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
    // Dos latas pueden ser de atún o de sardinas: hay que decir de qué.
    const of = food.unit.singular === 'lata' ? ` de ${foodId === 'atun' ? 'atún' : 'sardinas'}` : '';
    return `${n} ${n === 1 ? food.unit.singular : food.unit.plural}${of}`;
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
  /** El alimento que se está cambiando: la toma y la posición dentro de ella. */
  const [editing, setEditing] = useState<{ take: string; index: number } | null>(null);
  const [scope, setScope] = useState<SwapScope>('day');
  /** Con las otras familias a la vista (la carne al cambiar un lácteo, por ejemplo). */
  const [all, setAll] = useState(false);
  const resolve = makeFoodResolver(prefs.customFoods);
  const menu = dayMenuView(iso, rest, prefs, resolve);
  if (!menu) return null;
  const takes = menu.takes;
  const editTake = takes.find((t) => t.key === editing?.take);
  const editItem = editTake?.items[editing?.index ?? -1];
  const today = iso === todayIso;
  const options = editItem ? swapOptions(editItem.planned, prefs.customFoods, editItem.foodId) : [];
  const similar = options.filter((o) => o.similar);
  const others = options.filter((o) => !o.similar);
  const showOthers = all || others.some((o) => o.food.id === editItem?.foodId);

  function toggle(t: ShownTake) {
    const items = t.items.map(({ foodId, grams }) => ({ foodId, grams }));
    updatePrefs((p) => (t.done ? withoutExtra(p, iso, t.id) : withExtra(p, iso, { id: t.id, hour: t.hour, items })));
  }

  /** Una línea de la lista de cambios. */
  function option({ food, grams, extraFat }: SwapOption) {
    if (!editTake || !editItem) return null;
    const current = food.id === editItem.foodId;
    return (
      <li key={food.id}>
        <button onClick={() => choose(editTake.key, editItem, food.id)} aria-pressed={current} className="flex w-full items-center gap-3 py-2.5 text-left">
          <span className={`min-w-0 flex-1 text-sm ${current ? 'font-bold text-emerald-300' : 'text-neutral-100'}`}>
            {itemText({ foodId: food.id, grams }, food)}
            {food.id === editItem.planned.foodId && <span className="ml-1.5 text-[11px] font-normal text-neutral-500">lo del plan</span>}
            {extraFat >= FAT_WARNING && <span className="ml-1.5 whitespace-nowrap text-[11px] font-normal text-warn">+{extraFat} g grasa</span>}
          </span>
          <span className="num shrink-0 text-[11px] text-neutral-500">
            {Math.round((food.per100.p * grams) / 100)} P · {Math.round((food.per100.c * grams) / 100)} H
          </span>
          {current && <Check size={15} strokeWidth={3} className="shrink-0 text-emerald-300" aria-hidden />}
        </button>
      </li>
    );
  }

  /** Guarda el cambio y lo pone también en las tomas de ese día que ya estuvieran apuntadas. */
  function choose(take: string, item: SwappedItem, to: string) {
    updatePrefs((p) => {
      const menuSwaps = setSwap(p.menuSwaps, { iso, take, planned: item.planned.foodId, to, scope, now: Date.now() });
      const before = dayMenuView(iso, rest, p, resolve)!.takes;
      const after = dayMenuView(iso, rest, { ...p, menuSwaps }, resolve)!.takes;
      const entries = (p.extraFoods?.[iso] ?? []).map((entry) => {
        const t = before.findIndex((x) => x.id === entry.id);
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
                onClick={() => updatePrefs((p) => ({ ...p, menuSwaps: setMenuChoice(p.menuSwaps, iso, c, Date.now()) }))}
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
          const done = t.done;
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
                          setAll(false);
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
          <div className="mt-2 max-h-[55vh] overflow-y-auto pr-3">
            <ul className="divide-y divide-white/10">{similar.map((o) => option(o))}</ul>
            {others.length > 0 &&
              (showOthers ? (
                <>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-neutral-500">Otras opciones</p>
                  <ul className="divide-y divide-white/10">{others.map((o) => option(o))}</ul>
                </>
              ) : (
                <button onClick={() => setAll(true)} className="mt-2 w-full rounded-lg bg-white/5 py-2.5 text-xs font-bold text-neutral-300 transition-colors hover:bg-white/10">
                  Ver más ({others.length})
                </button>
              ))}
          </div>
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
