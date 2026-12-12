import { useState } from 'react';
import { Pencil } from 'lucide-react';

/** Lo que se puede cronometrar sin ser el WOD: sale como nombre del pulso en el Dashboard. */
export const CLOCK_OTHER_PRESETS = ['Fuerza', 'Carrera', 'Bici', 'Partido', 'Libre'] as const;
/** Nombre de un cronómetro «otra cosa» al que no se le ha dado nombre. */
export const CLOCK_OTHER_DEFAULT = 'Libre';
const MAX_NAME = 24;

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${on ? 'border-brand-gold bg-brand-gold/10 text-white' : 'border-white/15 text-neutral-300 hover:bg-white/5'}`;

/**
 * «¿Qué cronometras?» del reloj de entreno: el WOD de hoy (`value` null) u otra cosa con nombre. Con otra cosa el reloj no lleva
 * tope, fantasma ni rondas y no cuenta para el resultado del WOD: solo graba el pulso y la recuperación con ese nombre.
 */
export function ClockWhatPicker({
  value,
  onChange,
  noWod,
}: {
  value: string | null;
  onChange: (next: string | null) => void;
  /** El día no tiene WOD (descanso o sin WOD): solo queda «otra cosa». */
  noWod: boolean;
}) {
  const isPreset = value !== null && (CLOCK_OTHER_PRESETS as readonly string[]).includes(value);
  const [writing, setWriting] = useState(false);
  const custom = value !== null && !isPreset;

  return (
    <div className="mb-2" data-testid="clock-what">
      <p className="mb-1 text-xs font-semibold text-neutral-400">¿Qué cronometras?</p>
      {!noWod && (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              setWriting(false);
              onChange(null);
            }}
            aria-pressed={value === null}
            className={`flex-1 ${chip(value === null)} py-2 text-sm`}
          >
            El WOD
          </button>
          <button
            type="button"
            onClick={() => onChange(value ?? CLOCK_OTHER_DEFAULT)}
            aria-pressed={value !== null}
            className={`flex-1 ${chip(value !== null)} py-2 text-sm`}
          >
            Otra cosa
          </button>
        </div>
      )}
      {value !== null && (
        <div className={`flex flex-wrap gap-1.5 ${noWod ? '' : 'mt-2'}`}>
          {CLOCK_OTHER_PRESETS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                setWriting(false);
                onChange(name);
              }}
              aria-pressed={value === name}
              className={chip(value === name)}
            >
              {name}
            </button>
          ))}
          <button type="button" onClick={() => setWriting(true)} aria-pressed={custom || writing} className={`${chip(custom || writing)} flex items-center gap-1`}>
            <Pencil size={11} strokeWidth={2.5} aria-hidden="true" />
            {custom ? value : 'Escribir…'}
          </button>
        </div>
      )}
      {value !== null && (writing || custom) && (
        <input
          type="text"
          autoFocus={writing}
          maxLength={MAX_NAME}
          value={custom ? value : ''}
          onChange={(e) => onChange(e.target.value.trimStart() || CLOCK_OTHER_DEFAULT)}
          placeholder="Por ejemplo, Remo"
          aria-label="Nombre de lo que cronometras"
          className="mt-2 w-full rounded-lg bg-white/5 px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-brand-gold"
        />
      )}
    </div>
  );
}
