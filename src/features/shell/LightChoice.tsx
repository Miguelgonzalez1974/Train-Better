import { useState } from 'react';
import type { DayLightInfo } from '../../data/athlete/types';
import { feltLight, lightOptions } from '../../engine/dayLight';

export interface LightChoiceProps {
  light: DayLightInfo;
  /** Hoy toca un test de «Tu nivel» que depende de la opción (ver `levelTestDue`). */
  testDue: boolean;
  /** El check-in de hoy ya marca poca energía. */
  lowCheckIn: boolean;
  onApply: (choice: -1 | 0 | 1) => void;
}

/** «¿Cómo entrenas hoy?»: lo que propone el semáforo o, si quieres, más o menos. Se aplica al pulsar «Usar esta opción». */
export function LightChoice({ light, testDue, lowCheckIn, onApply }: LightChoiceProps) {
  const options = lightOptions(feltLight(light), lowCheckIn);
  const applied = light.choice ?? 0;
  const [picked, setPicked] = useState<-1 | 0 | 1>(applied);
  const current = options.find((o) => o.choice === picked) ?? options[0];

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-3 text-left" aria-label="Cómo entrenas hoy">
      <p className="text-[15px] font-semibold text-white">¿Cómo entrenas hoy?</p>
      <p className="text-[11.5px] text-neutral-500">Puedes cambiarlo hasta que empieces.</p>
      <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label="Opciones de entreno">
        {options.map((o) => {
          const on = current.choice === o.choice;
          return (
            <button
              key={o.choice}
              role="radio"
              aria-checked={on}
              onClick={() => setPicked(o.choice)}
              className={`rounded-xl border-[1.5px] px-3 py-2 text-left transition-colors duration-200 ${on ? 'border-brand-gold bg-brand-gold/10' : 'border-white/10 hover:bg-white/5'}`}
            >
              <span className="block text-[13px] font-semibold text-neutral-100">
                {o.label}
                {o.choice === 0 && <span className="font-medium text-brand-gold"> · recomendado</span>}
              </span>
              <span className="mt-0.5 block text-[12px] leading-snug text-neutral-400">{o.text}</span>
            </button>
          );
        })}
      </div>
      {testDue && <p className="mt-2 text-[12px] leading-snug text-neutral-300">Hoy toca un test: con esta opción {current.keepsTest ? 'se mantiene' : 'se aplaza'}.</p>}
      {current.choice === 1 && <p className="mt-2 text-[12px] leading-snug text-warn">Por encima de lo recomendado. Las cargas siguen ajustadas por tu check-in.</p>}
      {current.choice !== applied && (
        <button onClick={() => onApply(current.choice)} className="mt-2 flex h-10 w-full items-center justify-center rounded-xl border border-brand-gold text-[13px] font-semibold text-brand-gold transition-colors hover:bg-brand-gold/10">
          Usar esta opción
        </button>
      )}
    </section>
  );
}
