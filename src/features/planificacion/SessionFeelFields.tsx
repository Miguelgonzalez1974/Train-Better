import { Minus, Plus } from 'lucide-react';
import { RpeBar } from './RpeBar';

/** El esfuerzo de una sesión o de un entreno suelto («Hice otra cosa»). */
export function RpePicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <RpeBar value={value} onChange={onChange} label="Esfuerzo percibido (RPE)" />;
}

const DURATION_STEP = 5;
const DURATION_MIN = 10;
const DURATION_MAX = 240;

/** Duración del entreno con − y + de 5 en 5 minutos; `hint` es la línea pequeña de debajo del título. */
export function DurationStepper({ value, onChange, hint }: { value: number; onChange: (minutes: number) => void; hint?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-white/[0.03] p-3">
      <div>
        <p className="text-sm font-medium text-neutral-300">Duración entreno</p>
        {hint && <p className="text-[11px] text-neutral-500">{hint}</p>}
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange(Math.max(DURATION_MIN, value - DURATION_STEP))}
          aria-label="Menos tiempo"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-border text-neutral-300 transition-colors hover:border-brand-gold hover:text-brand-gold"
        >
          <Minus size={15} />
        </button>
        <span className="num min-w-16 text-center text-lg font-bold text-white">
          {value}
          <span className="ml-1 text-xs font-normal text-neutral-500">min</span>
        </span>
        <button
          onClick={() => onChange(Math.min(DURATION_MAX, value + DURATION_STEP))}
          aria-label="Más tiempo"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-border text-neutral-300 transition-colors hover:border-brand-gold hover:text-brand-gold"
        >
          <Plus size={15} />
        </button>
      </div>
    </div>
  );
}
