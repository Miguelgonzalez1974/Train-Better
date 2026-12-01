import { useState } from 'react';
import { Brain, Pencil, TrendingUp } from 'lucide-react';
import { RpeBar } from './RpeBar';

interface RpeCheckInProps {
  /** Solo hace falta cuando la tarjeta no vive ya pegada al nombre del movimiento (ej. el mazo de anotar,
   * donde esta ficha aparece dentro de una lista de varios levantamientos). En la tarjeta de sesión
   * normal se omite: la caja ya está debajo del movimiento al que pertenece, repetir el nombre sobra. */
  movementName?: string;
  /** Serie más pesada ya registrada hoy (workLog del mazo de anotar) — de aquí sale el peso, no se teclea. */
  topSet: { kg: number; reps: number };
  loggedRpe: number | null;
  estimated1rm?: number;
  onRate: (rpe: number) => void;
  /** Versión grande para el mazo de anotar (se mira de lejos y se toca con la mano mojada). */
  large?: boolean;
}

/**
 * Pendiente de valorar = acento dorado; ya valorada = acento verde ("hecho", el mismo verde que usa
 * el resto de la app). Degradado muy suave (8%/6% de opacidad, se apaga a transparente) — un matiz,
 * no un efecto marcado, para que la tarjeta se note "aparte" sin desentonar con el resto de la app,
 * que va plana en todo lo demás.
 */
const shellPending = 'rounded-xl border-l-2 border-brand-gold/50 bg-gradient-to-br from-brand-gold/[0.08] via-brand-gold/[0.02] to-transparent p-3.5';
const shellDone = 'rounded-xl border-l-2 border-brand-neon/40 bg-gradient-to-br from-brand-neon/[0.07] via-brand-neon/[0.02] to-transparent p-3.5';

/**
 * Calibra el coach para este levantamiento con un solo dato: el RPE de la serie más pesada que el
 * atleta ya registró en el mazo de anotar. Sustituye a la antigua ficha de "¿qué hiciste en tu serie
 * más pesada?" (kg/reps/RPE a mano + pastillas de sensación + reajuste en caliente de las series
 * que quedan) — esos dos primeros ya no aportan nada: el peso y las reps ya están en `workLog`, y el
 * atleta ajusta las series que quedan a mano con los +/- del mazo de anotar, no con una sugerencia
 * derivada de una sensación cualitativa. El RPE sigue alimentando `estimateE1RMFromRpe` y
 * `responseProfile` igual que antes.
 */
export function RpeCheckIn({ movementName, topSet, loggedRpe, estimated1rm, onRate, large = false }: RpeCheckInProps) {
  const [editing, setEditing] = useState(false);

  if (loggedRpe != null && !editing) {
    return (
      <div className={shellDone}>
        <div className="flex items-center justify-between gap-2">
          <span className={`flex items-center gap-1.5 text-neutral-300 ${large ? 'text-sm' : 'text-[11px]'}`}>
            <TrendingUp size={12} strokeWidth={2.5} className="shrink-0 text-brand-neon" />
            {movementName && <span className="font-semibold text-white">{movementName}: </span>}
            {topSet.kg} kg × {topSet.reps} @ RPE {loggedRpe}
            {estimated1rm ? (
              <>
                {' '}→ 1RM est. <span className="font-bold text-white">{estimated1rm} kg</span>
              </>
            ) : null}
          </span>
          <button
            onClick={() => setEditing(true)}
            className={`flex shrink-0 items-center gap-1 rounded-md border border-brand-border font-semibold text-neutral-400 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold ${large ? 'px-3 py-2 text-xs' : 'px-1.5 py-0.5 text-[11px]'}`}
          >
            <Pencil size={10} strokeWidth={2.5} />
            Editar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={shellPending}>
      <p className={`mb-2.5 font-semibold text-neutral-200 ${large ? 'text-base' : 'text-xs'}`}>
        {movementName && `${movementName}: `}
        {topSet.kg} kg × {topSet.reps} — ¿a qué RPE?
      </p>
      <RpeBar
        value={loggedRpe ?? undefined}
        onChange={(rpe) => {
          onRate(rpe);
          setEditing(false);
        }}
        label="Esfuerzo de la serie más pesada"
      />
      <p className={`mt-2.5 flex items-start gap-1.5 text-neutral-500 ${large ? 'text-xs' : 'text-[11px]'}`}>
        <Brain size={11} strokeWidth={2.5} className="mt-0.5 shrink-0 text-brand-neon" />
        Calibra la carga futura de este levantamiento.
      </p>
    </div>
  );
}
