import { useRef, useState, type PointerEvent } from 'react';

/** Cómo se llama cada nivel de esfuerzo y cómo se pinta (de verde suave a rojo máximo). */
export const RPE_META: Record<number, { label: string; short: string; color: string }> = {
  1: { label: 'Muy suave', short: 'apenas lo has notado', color: '#4ade80' },
  2: { label: 'Muy suave', short: 'apenas lo has notado', color: '#4ade80' },
  3: { label: 'Suave', short: 'con bastante margen', color: '#4ade80' },
  4: { label: 'Suave', short: 'con bastante margen', color: '#a3e635' },
  5: { label: 'Moderado', short: 'con margen de sobra', color: '#fbbf24' },
  6: { label: 'Moderado', short: 'con margen de sobra', color: '#fbbf24' },
  7: { label: 'Duro', short: 'quedaban 3 repeticiones', color: '#fb923c' },
  8: { label: 'Muy duro', short: 'quedaban 2 repeticiones', color: '#f97316' },
  9: { label: 'Casi al límite', short: 'quedaba 1 repetición', color: '#f87171' },
  10: { label: 'Máximo', short: 'no había una más', color: '#f87171' },
};

const SCALE = Array.from({ length: 10 }, (_, i) => i + 1);

interface RpeBarProps {
  /** El esfuerzo anotado; undefined = sin anotar. */
  value: number | undefined;
  /** Se llama al soltar (o al pulsar con el teclado), no mientras se arrastra. */
  onChange: (value: number) => void;
  /** Con él, tocar el valor ya anotado lo quita. */
  onClear?: () => void;
  label: string;
  testId?: string;
}

/**
 * El esfuerzo del 1 al 10 en una sola barra del alto de un botón: se toca o se arrastra el dedo, se rellena hasta el elegido y debajo dice
 * qué es. La usan las series pesadas, el cierre de sesión y «Hice otra cosa».
 */
export function RpeBar({ value, onChange, onClear, label, testId }: RpeBarProps) {
  const [drag, setDrag] = useState<number | null>(null);
  /** El gesto en curso: desde qué valor empezó y si, al soltar sin moverse, quita lo anotado. */
  const gesture = useRef<{ clears: boolean; at: number } | null>(null);
  const shown = drag ?? value;
  const meta = shown === undefined ? null : RPE_META[Math.round(shown)];

  const under = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(1, Math.min(10, Math.ceil(((e.clientX - box.left) / Math.max(1, box.width)) * 10)));
  };
  const pick = (n: number) => {
    if (onClear && n === value) onClear();
    else onChange(n);
  };

  return (
    <div>
      <div
        className="grid h-11 cursor-pointer touch-none select-none grid-cols-10 gap-0.5 overflow-hidden rounded-xl"
        role="radiogroup"
        aria-label={label}
        data-testid={testId}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const n = under(e);
          gesture.current = { clears: Boolean(onClear) && n === value, at: n };
          setDrag(n);
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g) return;
          const n = under(e);
          if (n === g.at) return;
          gesture.current = { clears: false, at: n };
          setDrag(n);
        }}
        onPointerUp={() => {
          const g = gesture.current;
          gesture.current = null;
          setDrag(null);
          if (!g) return;
          if (g.clears) onClear?.();
          else onChange(g.at);
        }}
        onPointerCancel={() => {
          gesture.current = null;
          setDrag(null);
        }}
      >
        {SCALE.map((n) => {
          const on = shown !== undefined && n <= shown;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              // El dedo y el ratón los lleva la barra entera; aquí solo el teclado (un clic sin puntero).
              onClick={(e) => {
                if (e.detail === 0) pick(n);
              }}
              className={`flex items-center justify-center text-sm font-extrabold ${on ? '' : 'bg-white/10 text-neutral-400'}`}
              style={on ? { background: RPE_META[n].color, color: '#0b0b0b' } : undefined}
            >
              {n}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 min-h-[1.125rem] text-center text-xs text-neutral-400" aria-live="polite">
        {meta ? (
          <>
            <b className="font-bold text-white">
              {shown} · {meta.label}
            </b>{' '}
            · {meta.short}
          </>
        ) : (
          'Toca o arrastra'
        )}
      </p>
    </div>
  );
}
