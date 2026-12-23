import { Check, Play } from 'lucide-react';
import { rexBus } from '../../lib/rexBus';

/**
 * La barra fija de abajo de la pestaña Sesión: siempre en el mismo sitio y con una sola acción principal (la naranja). Por empezar dice «Empezar»
 * (abre el primer bloque); con la sesión en marcha, «He acabado la sesión» (abre las tarjetas para anotar lo hecho). «Adaptar» abre a Rex con todo lo
 * que cambia la sesión de hoy (más suave, menos tiempo, cambiar un movimiento, me duele algo…). Debajo, «No voy a hacerla» (si no hay series anotadas).
 */
export function SessionActionBar({ started, onStart, onFinish, onSkip }: { started: boolean; onStart: () => void; onFinish: () => void; /** Sin él no sale «No voy a hacerla». */ onSkip?: () => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(3.9rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-xl flex-col bg-gradient-to-t from-brand-bg via-brand-bg/95 to-transparent px-4 pb-1.5 pt-6 md:bottom-3"
      data-testid="session-bar"
    >
      <div className="flex gap-2.5">
      <button
        onClick={() => rexBus.emit('open-rex')}
        data-testid="adapt-session"
        className="pointer-events-auto flex h-[3.25rem] shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-border bg-brand-surface px-5 text-[15px] font-bold text-white transition-colors duration-200 hover:border-brand-gold active:scale-[0.98]"
      >
        Adaptar
      </button>
      {started ? (
        <button
          onClick={onFinish}
          data-testid="finish-session"
          className="pointer-events-auto flex h-[3.25rem] flex-1 items-center justify-center gap-2 rounded-full bg-brand-orange px-5 text-base font-bold text-black shadow-md shadow-brand-orange/25 transition-all duration-200 hover:bg-brand-orange-dark active:scale-[0.98]"
        >
          <Check size={20} strokeWidth={3} aria-hidden />
          He acabado la sesión
        </button>
      ) : (
        <button
          onClick={onStart}
          data-testid="start-session"
          className="pointer-events-auto flex h-[3.25rem] flex-1 items-center justify-center gap-2 rounded-full bg-brand-orange px-5 text-base font-bold text-black shadow-md shadow-brand-orange/25 transition-all duration-200 hover:bg-brand-orange-dark active:scale-[0.98]"
        >
          <Play size={18} strokeWidth={3} fill="currentColor" aria-hidden />
          Empezar
        </button>
      )}
    </div>
      {onSkip ? (
        <button onClick={onSkip} data-testid="skip-session" className="pointer-events-auto mt-1 self-center px-3 py-1.5 text-[13px] font-medium text-neutral-300 underline underline-offset-4">
          No voy a hacerla
        </button>
      ) : (
        <div className="h-1" />
      )}
    </div>
  );
}
