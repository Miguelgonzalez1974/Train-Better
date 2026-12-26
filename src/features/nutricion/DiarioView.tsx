import { useEffect, useMemo, useState } from 'react';
import { Apple, ChevronRight, Coffee, Moon, Plus, Scale, ScanBarcode, Star, Sunrise, ToggleRight, UtensilsCrossed, X, type LucideIcon } from 'lucide-react';
import { makeFoodResolver } from '../../engine/customFoods';
import { totalsOf } from '../../engine/mealBuilder';
import { fixedPortion } from '../../engine/mealBuilder';
import { NUTRITION_DAY_LABEL, type NutritionDayType } from '../../engine/nutritionPlan';
import type { ExtraFoodEntry } from '../../data/athlete/types';
import { Modal } from '../shell/Modal';
import { DAY_TYPE_STYLE } from '../planificacion/NutritionGlance';
import { BarcodeScanner } from './BarcodeScanner';
import { ExtraFoodPanel } from './ExtraFoodPanel';
import { MacroRing } from './MacroRing';
import { MisAlimentosPanel } from './MisAlimentosPanel';
import { SeasonMenuCard } from './SeasonMenuCard';
import { RexMeal } from './RexMeal';
import { ScreenRex } from '../dashboard/ScreenRex';
import { routeAsk } from '../dashboard/rexAskRouter';
import { REX_HINTS } from '../dashboard/rexHints';
import { rexBus } from '../../lib/rexBus';
import { handoff } from '../../lib/handoff';
import { QuantityStepper } from './QuantityStepper';
import {
  addDays,
  dayCoverage,
  dayLabel,
  dayTarget,
  eatenFor,
  hourText,
  MACRO_COLOR,
  MEAL_MOMENT_LABEL,
  mealMomentOf,
  parseIso,
  withExtra,
  withExtraItemGrams,
  withoutExtra,
  type MealMoment,
} from './nutritionData';
import { NutritionWeek } from './NutritionWeek';
import type { NutritionShared } from './shared';

const DAY_TYPES: NutritionDayType[] = ['descanso', 'ligero', 'normal', 'alto'];
const DAY_TYPE_SHORT: Record<NutritionDayType, string> = { descanso: 'Descanso', ligero: 'Ligero', normal: 'Normal', alto: 'Fuerte' };
/** Cuántos alimentos "recientes" se ofrecen para añadir de un toque, y cuántos días atrás se mira. */
const RECENT_COUNT = 6;
const RECENT_DAYS = 21;

/** Icono y color de cada momento del día en «Lo que has comido». */
const MOMENT_STYLE: Record<MealMoment, { Icon: LucideIcon; color: string }> = {
  desayuno: { Icon: Sunrise, color: '#fbbf24' },
  'media-manana': { Icon: Coffee, color: '#38bdf8' },
  comida: { Icon: UtensilsCrossed, color: '#4ade80' },
  merienda: { Icon: Apple, color: '#a78bfa' },
  cena: { Icon: Moon, color: '#818cf8' },
};

/** «Martes 8 dic». */
function longDate(iso: string): string {
  const d = parseIso(iso);
  const wd = d.toLocaleDateString('es-ES', { weekday: 'long' });
  return `${wd.charAt(0).toUpperCase() + wd.slice(1)} ${d.getDate()} ${d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}`;
}

/** Cambio de peso en las últimas ~2 semanas (kg, con signo) y los últimos pesajes para la línea de tendencia. */
function weightTrend(log: { date: string; kg: number }[], todayIso: string): { delta: number | null; points: number[] } {
  const sorted = [...log].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) return { delta: null, points: sorted.map((e) => e.kg) };
  const last = sorted[sorted.length - 1];
  const since = addDays(todayIso, -14);
  const base = sorted.find((e) => e.date >= since && e.date < last.date) ?? sorted[sorted.length - 2];
  return { delta: Math.round((last.kg - base.kg) * 10) / 10, points: sorted.slice(-6).map((e) => e.kg) };
}

function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return null;
  const w = 58;
  const h = 22;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((p, i) => [2 + (i / (points.length - 1)) * (w - 4), 3 + (1 - (p - min) / span) * (h - 6)] as const);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <polyline points={xy.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={2.8} fill={color} />
    </svg>
  );
}

interface DiarioViewProps {
  shared: NutritionShared;
  iso: string;
  onChangeIso: (iso: string) => void;
}

/**
 * Diario del día: dos anillos (proteína e hidratos) que se llenan según apuntas lo que comes, sin comida ni hora que
 * elegir. El objetivo es el del día según el entreno y tu peso. Lo apuntado se guarda como `extraFoods` del día.
 */
export function DiarioView({ shared, iso, onChangeIso }: DiarioViewProps) {
  const { prefs, weightKg, todayIso, updatePrefs, getWeek, bodyweightLog, openWeight } = shared;
  const day = getWeek(iso).find((d) => d.iso === iso);
  const [typeOverride, setTypeOverride] = useState<NutritionDayType | null>(null);
  const [changingType, setChangingType] = useState(false);
  const [adding, setAdding] = useState(false);
  const [scanning, setScanning] = useState(false);
  /** iblioteca: el escáner se abrió desde Mis alimentos (guarda productos sin apuntarlos); al cerrarlo se vuelve a Mis alimentos. */
  const [scanMode, setScanMode] = useState<'diario' | 'biblioteca'>('diario');
  const [myFoods, setMyFoods] = useState(false);
  /** Nombre con el que se abre «Mis alimentos» cuando Rex no conoce lo que has dicho. */
  const [myFoodsName, setMyFoodsName] = useState('');
  useEffect(() => {
    setTypeOverride(null);
    setChangingType(false);
  }, [iso]);
  // Lo que Rex deja dicho desde otra pantalla («escanea un producto», «apunta comida»): se recoge una sola vez al llegar.
  useEffect(() => {
    const act = handoff.take('nutri-act');
    if (act === 'scan') setScanning(true);
    else if (act === 'comida') {
      const t = window.setTimeout(() => {
        const input = document.querySelector<HTMLInputElement>('input[aria-label="Qué has comido"]');
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input?.focus();
      }, 400);
      return () => window.clearTimeout(t);
    }
  }, []);

  const dayType = typeOverride ?? day?.type ?? 'normal';
  const objective = useMemo(() => dayTarget(dayType, weightKg, iso), [dayType, weightKg, iso]);

  const resolve = useMemo(() => makeFoodResolver(prefs.customFoods), [prefs.customFoods]);
  const entries = prefs.extraFoods?.[iso] ?? [];
  const rows = entries.map((e) => {
    const t = totalsOf(e.items, resolve);
    const items = e.items.flatMap((it, index) => {
      const food = resolve(it.foodId);
      if (!food) return [];
      return [{ index, food, grams: it.grams }];
    });
    return { entry: e, items, protein: t.protein, carbs: t.carbs };
  });

  function setGrams(entryId: string, itemIndex: number, grams: number) {
    updatePrefs((p) => withExtraItemGrams(p, iso, entryId, itemIndex, grams));
  }
  const done = rows.reduce((acc, r) => ({ protein: acc.protein + r.protein, carbs: acc.carbs + r.carbs }), { protein: 0, carbs: 0 });
  const missing = { protein: Math.max(0, objective.protein - done.protein), carbs: Math.max(0, objective.carbs - done.carbs) };
  const covered = missing.protein === 0 && missing.carbs === 0;
  // Las tomas por momento del día (por la hora de cada apunte), en orden.
  const groups = (() => {
    const order: MealMoment[] = ['desayuno', 'media-manana', 'comida', 'merienda', 'cena'];
    const sorted = [...rows].sort((x, y) => x.entry.hour - y.entry.hour);
    return order
      .map((moment) => {
        const list = sorted.filter((r) => mealMomentOf(r.entry.hour) === moment);
        return {
          moment,
          rows: list,
          hour: list[0]?.entry.hour ?? 0,
          protein: list.reduce((a, r) => a + r.protein, 0),
          carbs: list.reduce((a, r) => a + r.carbs, 0),
        };
      })
      .filter((g) => g.rows.length > 0);
  })();
  const trend = weightTrend(bodyweightLog, todayIso);

  // Lo que más has apuntado estas semanas: un toque y se añade con su ración habitual.
  const recents = useMemo(() => {
    const since = addDays(todayIso, -RECENT_DAYS);
    const count = new Map<string, number>();
    for (const [date, list] of Object.entries(prefs.extraFoods ?? {})) {
      if (date < since) continue;
      for (const e of list) for (const it of e.items) count.set(it.foodId, (count.get(it.foodId) ?? 0) + 1);
    }
    return [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => resolve(id))
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .slice(0, RECENT_COUNT);
  }, [prefs.extraFoods, todayIso, resolve]);

  const nowHour = new Date().getHours() + new Date().getMinutes() / 60;
  function quickAdd(foodId: string) {
    const food = resolve(foodId);
    if (!food) return;
    const entry: ExtraFoodEntry = { id: `extra${Date.now()}`, hour: iso === todayIso ? nowHour : 12, items: [{ foodId, grams: fixedPortion(food).grams }] };
    updatePrefs((p) => withExtra(p, iso, entry));
  }

  return (
    <div className="flex flex-col gap-4 pb-44">
      {/* Rex, en su esquina de siempre: dice cómo vas de comida hoy y lleva a la caja «He comido…». */}
      <ScreenRex
        id="nutricion-dia"
        screen="nutricion"
        lead={covered ? 'Día cubierto.' : 'Nutrición.'}
        tone={covered ? 'good' : 'info'}
        mood={covered ? 'happy' : 'idle'}
        text={
          covered
            ? 'Ya llevas lo que te toca de proteína e hidratos.'
            : `Te faltan ${missing.protein} g de proteína y ${missing.carbs} g de hidratos. Cuéntame lo que comas y lo apunto.`
        }
        stats={`Proteína ${Math.round(done.protein)} de ${objective.protein} g · Hidratos ${Math.round(done.carbs)} de ${objective.carbs} g`}
        actions={[{ label: 'He comido…', target: 'nutri-comido' }]}
        onAction={(target) => {
          if (target !== 'nutri-comido') return;
          const input = document.querySelector<HTMLInputElement>('input[aria-label="Qué has comido"]');
          input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          input?.focus();
        }}
        ask={(text) =>
          routeAsk(text, 'nutricion', {
            todayIso,
            missing: () => missing,
            onWeightLogged: () => rexBus.emit('nutri-weight', 'refresh'),
            local: {
              // «Escanea un producto»: se abre aquí mismo.
              escanear: () => {
                setScanning(true);
                return 'close';
              },
            },
          })
        }
        hints={REX_HINTS.nutricion}
        lab={[
          {
            title: 'Apuntar y ajustar',
            items: [
              { label: 'Añadir alimento', icon: Plus, onClick: () => setAdding(true) },
              { label: 'Escanear un producto', hint: 'código de barras', icon: ScanBarcode, onClick: () => setScanning(true) },
              { label: 'Mis alimentos', icon: Star, onClick: () => setMyFoods(true) },
              { label: 'Registrar mi peso', hint: `${weightKg} kg`, icon: Scale, onClick: () => rexBus.emit('nutri-weight') },
              { label: 'Cambiar el tipo de día', hint: 'ligero · normal · fuerte', icon: ToggleRight, onClick: () => setChangingType(true) },
            ],
          },
        ]}
      />
      {/* La línea del día, como en las otras pestañas: fecha, tipo de día y peso (tocar el peso lo registra). */}
      <p className="-mt-3 flex flex-wrap items-center gap-x-1.5 text-sm text-neutral-400" data-testid="nutrition-dayline">
        <span>{longDate(iso)}</span>
        <span aria-hidden>·</span>
        <span>{NUTRITION_DAY_LABEL[dayType].toLowerCase()}</span>
        <span aria-hidden>·</span>
        <button onClick={openWeight} className="num underline decoration-dotted underline-offset-2 hover:text-white" aria-label={`Peso corporal, ${String(weightKg).replace('.', ',')} kilos. Registrar peso`}>
          {String(weightKg).replace('.', ',')} kg
        </button>
        {iso !== todayIso && (
          <button onClick={() => onChangeIso(todayIso)} className="ml-1 text-xs font-semibold text-brand-gold underline decoration-dotted">
            Volver a hoy
          </button>
        )}
      </p>

      <NutritionWeek
        week={getWeek(iso)}
        selectedIso={iso}
        todayIso={todayIso}
        coverage={(d) => {
          const eaten = eatenFor(prefs, d.iso);
          if (eaten.count === 0) return { ratio: 0, covered: false };
          return dayCoverage(eaten, d.iso === iso ? objective : dayTarget(d.type, weightKg, d.iso));
        }}
        onPick={onChangeIso}
        onShiftWeek={(delta) => onChangeIso(addDays(iso, delta * 7))}
      />

      {/* Los dos anillos del día */}
      <section className="rounded-2xl bg-white/[0.045] px-4 pb-4 pt-5" aria-label="Proteína e hidratos del día">
        <div className="flex items-start justify-around">
          <MacroRing label="Proteína" value={done.protein} target={objective.protein} size={132} strokeWidth={10} color={MACRO_COLOR.protein} />
          <MacroRing label="Hidratos" value={done.carbs} target={objective.carbs} size={132} strokeWidth={10} color={MACRO_COLOR.carbs} />
        </div>
        <p className="mt-3 text-center text-sm font-semibold text-neutral-200">
          {entries.length === 0
            ? 'Apunta lo que vayas comiendo y los anillos se llenan.'
            : covered
              ? 'Objetivo del día cubierto.'
              : `Te faltan ${missing.protein} g de proteína y ${missing.carbs} g de hidratos.`}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-neutral-500">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DAY_TYPE_STYLE[dayType]}`}>{NUTRITION_DAY_LABEL[dayType]}</span>
          <span>para {String(weightKg).replace('.', ',')} kg</span>
          <button onClick={() => setChangingType((v) => !v)} className="font-semibold text-neutral-400 underline decoration-dotted hover:text-white">
            {changingType ? 'Cerrar' : 'Cambiar'}
          </button>
        </div>
        {changingType && (
          <div className="mt-2 flex gap-0.5 rounded-lg bg-white/5 p-0.5" role="tablist" aria-label="Tipo de día">
            {DAY_TYPES.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={dayType === t}
                onClick={() => setTypeOverride(t === day?.type ? null : t)}
                className={`flex-1 rounded-md py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide transition-colors ${
                  dayType === t ? 'bg-white/10 text-white' : 'text-neutral-500 hover:text-neutral-200'
                }`}
              >
                {DAY_TYPE_SHORT[t]}
              </button>
            ))}
          </div>
        )}
      </section>

      <SeasonMenuCard iso={iso} todayIso={todayIso} rest={dayType === 'descanso'} prefs={prefs} updatePrefs={updatePrefs} />

      {/* Rex: escribes lo que has comido y lo apunta (tras enseñártelo). */}
      <RexMeal
        shared={shared}
        iso={iso}
        missing={missing}
        onScan={() => setScanning(true)}
        onCreateFood={(name) => {
          setMyFoodsName(name);
          setMyFoods(true);
        }}
      />

      <button
        onClick={() => setAdding(true)}
        className="flex items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-black shadow-md shadow-brand-orange/20 transition-all duration-200 hover:bg-brand-orange-dark"
      >
        <Plus size={16} strokeWidth={2.5} /> Añadir alimento
      </button>

      {recents.length > 0 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between px-0.5">
            <h2 className="text-[17px] font-semibold text-white">Lo de siempre</h2>
            <span className="text-[11px] text-neutral-500">un toque y se apunta</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recents.map((f) => (
              <button
                key={f.id}
                onClick={() => quickAdd(f.id)}
                className="flex min-h-[34px] items-center gap-1 rounded-full border border-brand-border px-3 py-1.5 text-xs text-neutral-200 transition-colors hover:border-brand-gold hover:text-white"
              >
                <Plus size={12} className="shrink-0 text-neutral-400" aria-hidden="true" />
                {f.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lo comido, agrupado por momentos según la hora del apunte: cada toma con su icono, su hora y lo que aporta. */}
      {rows.length > 0 && (
        <div data-testid="eaten-list">
          <div className="mb-2 flex items-baseline justify-between px-0.5">
            <h2 className="text-[17px] font-semibold text-white">Lo que has comido</h2>
            <span className="text-[11px] text-neutral-500">
              {rows.length} {rows.length === 1 ? 'toma' : 'tomas'}
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            {groups.map((g) => {
              const { Icon, color } = MOMENT_STYLE[g.moment];
              return (
                <section key={g.moment} className="rounded-2xl bg-white/[0.045] px-4 py-3" data-testid={`moment-${g.moment}`}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]" style={{ backgroundColor: `${color}24`, color }}>
                      <Icon size={17} strokeWidth={2.25} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold leading-tight text-white">{MEAL_MOMENT_LABEL[g.moment]}</span>
                      <span className="num block text-xs text-neutral-400">{hourText(g.hour)}</span>
                    </span>
                    <span className="num rounded-md px-1.5 py-0.5 text-[11px] font-extrabold" style={{ backgroundColor: `${MACRO_COLOR.protein}26`, color: `color-mix(in srgb, ${MACRO_COLOR.protein} 75%, rgb(var(--c-white)))` }}>
                      {Math.round(g.protein)} P
                    </span>
                    <span className="num rounded-md px-1.5 py-0.5 text-[11px] font-extrabold" style={{ backgroundColor: `${MACRO_COLOR.carbs}26`, color: `color-mix(in srgb, ${MACRO_COLOR.carbs} 70%, rgb(var(--c-white)))` }}>
                      {Math.round(g.carbs)} H
                    </span>
                  </div>
                  <ul className="mt-1.5 divide-y divide-white/5 border-t border-white/5">
                    {g.rows.map(({ entry, items }) => (
                      <li key={entry.id} className="flex items-start gap-2 py-2">
                        <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
                          {items.map((it) => (
                            <li key={`${entry.id}-${it.index}`} className="flex items-center justify-between gap-2">
                              <span className="min-w-0 flex-1 text-sm leading-snug text-neutral-100">{it.food.name}</span>
                              <QuantityStepper size="sm" food={it.food} grams={it.grams} onChange={(gr) => setGrams(entry.id, it.index, gr)} />
                            </li>
                          ))}
                        </ul>
                        <button
                          onClick={() => updatePrefs((p) => withoutExtra(p, iso, entry.id))}
                          aria-label="Quitar"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-bad/10 hover:text-bad"
                        >
                          <X size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {adding && (
        <Modal open onClose={() => setAdding(false)} title={`Añadir al diario · ${dayLabel(iso, todayIso)}`}>
          <ExtraFoodPanel prefs={prefs} updatePrefs={updatePrefs} iso={iso} defaultHour={iso === todayIso ? nowHour : 12} onDone={() => setAdding(false)} mode="diario" />
        </Modal>
      )}

      {scanning && (
        <BarcodeScanner
          shared={shared}
          iso={iso}
          mode={scanMode}
          onClose={() => {
            setScanning(false);
            if (scanMode === 'biblioteca') setMyFoods(true);
            setScanMode('diario');
          }}
        />
      )}

      {myFoods && (
        <Modal open onClose={() => setMyFoods(false)} title="Mis alimentos">
          <MisAlimentosPanel
            shared={shared}
            initialName={myFoodsName}
            onScan={() => {
              // El escáner va a pantalla completa fuera del modal: se cierra Mis alimentos y se vuelve a él al terminar.
              setMyFoods(false);
              setScanMode('biblioteca');
              setScanning(true);
            }}
          />
        </Modal>
      )}

      {/* «Tu nutrición»: el peso con su tendencia y tus alimentos, como «Tu plan» en Objetivos. */}
      <div>
        <h2 className="mb-2 px-0.5 text-[17px] font-semibold text-white">Tu nutrición</h2>
        <div className="divide-y divide-white/[0.06] rounded-2xl bg-white/[0.045]" data-testid="nutrition-links">
          <button onClick={openWeight} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-good/15 text-good">
              <Scale size={17} strokeWidth={2.25} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">Mi peso</span>
              <span className="num block text-xs text-neutral-400">
                {String(weightKg).replace('.', ',')} kg
                {trend.delta !== null && ` · ${trend.delta > 0 ? '+' : trend.delta < 0 ? '−' : '±'}${String(Math.abs(trend.delta)).replace('.', ',')} en 2 sem.`}
              </span>
            </span>
            <Sparkline points={trend.points} color="#4ade80" />
            <ChevronRight size={16} className="shrink-0 text-neutral-500" aria-hidden="true" />
          </button>
          <button
            onClick={() => {
              setMyFoodsName('');
              setMyFoods(true);
            }}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-brand-gold/15 text-brand-gold">
              <Star size={17} strokeWidth={2.25} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">Mis alimentos</span>
              <span className="block text-xs text-neutral-400">
                {(prefs.customFoods?.length ?? 0) > 0 ? `${prefs.customFoods?.length} creados · ` : ''}escanear un producto
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-neutral-500" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-neutral-600">
        Orientativo, no una dieta ni un consejo médico. Las cantidades son aproximadas (carne, pescado, arroz, pasta y patata, en crudo) y no cuentan calorías.
      </p>
    </div>
  );
}
