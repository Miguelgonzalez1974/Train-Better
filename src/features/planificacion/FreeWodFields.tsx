import { Timer } from 'lucide-react';
import type { FreeWod, FreeWodMode } from './freeWod';
import { WodResultBig } from './WodResultBig';

const soft = 'rgba(255,255,255,0.75)';
const accent = '#c8f27a';

const MODES: { id: FreeWodMode; label: string }[] = [
  { id: 'time', label: 'Por tiempo' },
  { id: 'rounds', label: 'Rondas' },
  { id: 'none', label: 'Sin resultado' },
];

/** «Resultado»: por tiempo, por rondas o sin resultado, con los números grandes de siempre. Sobre fondo oscuro, también con el tema claro. */
export function FreeWodFields({ value, onChange }: { value: FreeWod; onChange: (next: FreeWod) => void }) {
  return (
    <div className="force-dark rounded-2xl p-3.5 text-white" style={{ background: '#171717' }} data-testid="free-wod">
      <p className="text-sm font-bold">Resultado del WOD</p>
      <div role="radiogroup" aria-label="Resultado del WOD" className="mt-2 flex gap-1.5">
        {MODES.map((m) => {
          const on = value.mode === m.id;
          return (
            <button key={m.id} role="radio" aria-checked={on} onClick={() => onChange({ ...value, mode: m.id })} className="min-h-10 flex-1 rounded-full px-1.5 text-xs font-bold" style={on ? { background: accent, color: '#14200a' } : { background: 'rgba(255,255,255,0.14)', color: '#fff' }} data-testid={`free-wod-${m.id}`}>
              {m.label}
            </button>
          );
        })}
      </div>
      {value.mode !== 'none' && (
        <div className="mt-3">
          <WodResultBig noCap scoreType={value.mode === 'time' ? 'time' : 'rounds+reps'} form={value.form} onChange={(patch) => onChange({ mode: value.mode, form: { ...value.form, ...patch } })} accent={accent} />
        </div>
      )}
      {value.fromClock && value.mode !== 'none' && (
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs" style={{ color: soft }} data-testid="free-wod-clock">
          <Timer size={14} aria-hidden /> Traído de tu crono, puedes cambiarlo
        </p>
      )}
    </div>
  );
}
