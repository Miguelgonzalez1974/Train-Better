import { ChevronRight, Moon } from 'lucide-react';
import { hoursText } from '../../engine/energy';
import type { ReadinessScore } from '../../engine/readinessScore';
import { PartGuard } from '../shell/PartGuard';
import { MiniCard } from './MiniCard';

/**
 * La noche de ayer como minitarjeta, la primera de «Tu día»: las horas dormidas (y de dónde salen) y lo que te devolvieron en energía. Al tocarla se
 * abre la pantalla del sueño. Sin las horas del check-in (se suponen) no sale: no hay noche que contar.
 */
export function SleepMini({ readiness, source, onOpen }: { readiness: ReadinessScore; source: 'pulsera' | 'check-in'; onOpen: () => void }) {
  const e = readiness.energy;
  if (!e || !e.sleepKnown) return null;
  const net = e.sleepGain - e.shortNight;
  const subtitle = [hoursText(e.sleepHours), source, e.shortNight > 0 ? 'noche corta' : null].filter(Boolean).join(' · ');
  return (
    <PartGuard name="el sueño" fallback={null}>
      <MiniCard
        icon={Moon}
        tone="sueno"
        title="Sueño"
        subtitle={subtitle}
        testId="sleep-card"
        onOpen={onOpen}
        chip={
          <span className={`num inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold ${net >= 0 ? 'bg-sleep/15 text-sleep' : 'bg-white/10 text-white'}`} data-testid="energy-pill">
            {net >= 0 ? '+' : '−'}
            {Math.abs(net)} %
          </span>
        }
        trailing={<ChevronRight size={16} className="text-neutral-600" aria-hidden="true" />}
      />
    </PartGuard>
  );
}
