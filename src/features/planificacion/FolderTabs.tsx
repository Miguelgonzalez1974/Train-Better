import type { ReactNode } from 'react';
import { Flame, type LucideIcon } from 'lucide-react';
import { BLOCK_META } from '../shell/blockMeta';

/** Qué hoja de la tarjeta está delante: el calentamiento o el trabajo. */
export type CardSheet = 'warm' | 'work';

/** La forma de la pestaña de una carpeta: los lados inclinados y las esquinas de arriba suaves. */
const TAB_SHAPE = 'polygon(0 100%, 9px 7px, 13px 2px, 19px 0, calc(100% - 19px) 0, calc(100% - 13px) 2px, calc(100% - 9px) 7px, 100% 100%)';

const fill = (color: string) => `color-mix(in srgb, ${color} 14%, rgb(var(--c-brand-surface)))`;
const ink = (color: string) => `color-mix(in srgb, ${color} 72%, rgb(var(--c-white)))`;

const WARMED_KEY = 'train-better:warmed';

/** Las tarjetas en las que ya has tocado «Ya he calentado» ese día (solo en este aparato). */
export function readWarmed(date: string): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(WARMED_KEY) ?? 'null') as { date: string; cards: string[] } | null;
    return saved?.date === date ? saved.cards : [];
  } catch {
    return [];
  }
}

export function saveWarmed(date: string, cards: string[]): void {
  try {
    localStorage.setItem(WARMED_KEY, JSON.stringify({ date, cards }));
  } catch {
    /* sin almacenamiento, se recuerda solo mientras la app siga abierta */
  }
}

/**
 * Dos carpetas montadas: la elegida delante y más alta, la otra asomando por detrás; debajo, la hoja de la que está delante. En la de
 * calentar, el botón que pasa al trabajo.
 */
export function FolderTabs({
  sheet,
  onSheet,
  warmed,
  onWarmed,
  workLabel,
  WorkIcon,
  color,
  warm,
  work,
}: {
  sheet: CardSheet;
  onSheet: (sheet: CardSheet) => void;
  warmed: boolean;
  onWarmed: () => void;
  workLabel: string;
  WorkIcon: LucideIcon;
  color: string;
  warm: ReactNode;
  work: ReactNode;
}) {
  const warmColor = BLOCK_META.warmup.color;
  const front = sheet === 'warm' ? warmColor : color;
  const tabs = [
    { id: 'warm' as const, label: warmed ? 'Calentar ✓' : 'Calentar', Icon: Flame, tint: warmColor },
    { id: 'work' as const, label: workLabel, Icon: WorkIcon, tint: color },
  ];
  return (
    <div>
      <div className="flex h-[42px] items-end" role="tablist">
        {tabs.map(({ id, label, Icon, tint }, i) => {
          const active = sheet === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSheet(id)}
              data-testid={`sheet-tab-${id}`}
              className={`flex w-[54%] max-w-[180px] items-center justify-center gap-1.5 whitespace-nowrap transition-[height] duration-200 ${
                active ? 'relative z-[2] h-[42px] text-[15px] font-bold' : 'relative z-[1] h-8 text-[13px] font-medium text-neutral-500'
              } ${i > 0 ? '-ml-6' : ''}`}
              style={{ clipPath: TAB_SHAPE, background: active ? fill(tint) : 'rgb(var(--c-brand-surface-muted))', ...(active ? { color: ink(tint) } : {}) }}
            >
              <Icon size={active ? 15 : 13} strokeWidth={2.5} aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="rounded-xl rounded-tl-none px-3 pb-3 pt-2" style={{ background: fill(front) }} data-testid={`sheet-${sheet}`}>
        {sheet === 'warm' ? (
          <>
            {warm}
            <button type="button" onClick={onWarmed} className="mt-3 min-h-11 w-full rounded-lg bg-brand-bg text-sm font-semibold text-white" data-testid="warmed-done">
              Ya he calentado
            </button>
          </>
        ) : (
          work
        )}
      </div>
    </div>
  );
}
