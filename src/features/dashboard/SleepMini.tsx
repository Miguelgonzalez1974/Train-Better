import { Moon } from 'lucide-react';
import { hoursText, morningRows } from '../../engine/energy';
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
        fold
        chip={
          <span className={`num inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold ${net >= 0 ? 'bg-sleep/15 text-sleep' : 'bg-white/10 text-white'}`} data-testid="energy-pill">
            {net >= 0 ? '+' : '−'}
            {Math.abs(net)} %
          </span>
        }
      >
        <div className="flex flex-col gap-2">
          <dl className="flex flex-col gap-1.5" data-testid="sleep-detail">
            {morningRows(e)
              .filter((row) => row.key === 'sueno' || row.key === 'noche-corta')
              .map((row) => (
                <div key={row.key} className="flex items-baseline justify-between gap-3 text-[13px]">
                  <dt className="min-w-0 text-neutral-300">{row.label}</dt>
                  <dd className={`num shrink-0 font-semibold ${row.value < 0 ? 'text-white' : 'text-sleep'}`}>
                    {row.value >= 0 ? '+' : '−'}
                    {Math.abs(row.value)} %
                  </dd>
                </div>
              ))}
          </dl>
          <button type="button" onClick={onOpen} className="min-h-9 text-center text-[13px] font-medium text-neutral-300 transition-colors hover:text-white" data-testid="sleep-open">
            Abrir el sueño
          </button>
        </div>
      </MiniCard>
    </PartGuard>
  );
}
