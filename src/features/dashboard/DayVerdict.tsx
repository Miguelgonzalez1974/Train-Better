import { Sun } from 'lucide-react';
import { MiniCard } from './MiniCard';
import type { StrapLink } from '../morning/strapLink';

/**
 * La frase de hoy en palabras, bajo los aros: lo que dice el consejo del día (`dayAdvice`, que lee lo mismo que los aros y el semáforo del
 * coach, así que no los contradice) en dos líneas: lo importante y, en gris, el porqué. Los números quedan al tocar un aro.
 */
export function DayVerdict({ lead, reason }: { lead: string; reason: string }) {
  return (
    <p className="px-3 text-center" data-testid="day-verdict">
      <span className="block text-[15px] font-semibold leading-snug text-white">{lead}</span>
      {reason && <span className="mt-0.5 block text-xs leading-snug text-neutral-400">{reason}</span>}
    </p>
  );
}

/**
 * Lo primero del día cuando aún no hay check-in: una minitarjeta como las demás, con el chip dorado «Contestar». La sesión de hoy espera debajo
 * sin su botón de empezar (ver `SessionCard` con `quiet`).
 */
export function CheckinHero({ onOpen, strap }: { onOpen: () => void; /** La pulsera en este móvil; null si no se usa. */ strap?: StrapLink | null }) {
  return (
    <MiniCard
      icon={Sun}
      tone="coach"
      title="Check-in de la mañana"
      subtitle={
        strap ? (
          <span className="flex items-center gap-1.5" data-testid="checkin-strap" data-link={strap}>
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${strap === 'connected' ? 'bg-good' : 'bg-bad'}`} aria-hidden="true" />
            {strap === 'connected' ? 'Pulsera conectada' : 'Pulsera desconectada'}
          </span>
        ) : (
          '30 segundos · ajusta tu día'
        )
      }
      onOpen={onOpen}
      testId="checkin-hero"
      chip={
        <span className="inline-flex h-7 items-center rounded-md bg-brand-gold px-2.5 text-xs font-bold text-black" data-testid="checkin-start">
          Contestar
        </span>
      }
    />
  );
}
