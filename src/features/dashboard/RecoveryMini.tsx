import { useState } from 'react';
import { ChevronDown, HeartPulse } from 'lucide-react';
import { RECOVERY_NOW_LABEL, type RecoveryNow } from '../../engine/recoveryNow';
import { PartGuard } from '../shell/PartGuard';
import { MiniCard } from './MiniCard';

const CHIP = { buena: 'bg-good/15 text-good', normal: 'bg-white/10 text-white', baja: 'bg-warn/15 text-warn' } as const;
const INK = { good: 'text-good', warn: 'text-warn', plain: 'text-neutral-300' } as const;

/**
 * Cómo vas de recuperación hoy, en una minitarjeta: la nota (Buena / Normal / Baja) y, al tocarla, las pistas (pulso en reposo, HRV, bajada tras
 * entrenar, últimas bajadas y las piernas de ayer) con el paso al Escáner. Solo informa: no cambia nada de lo que programa el coach.
 */
export function RecoveryMini({ recovery, onOpenScanner }: { recovery: RecoveryNow; onOpenScanner: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <PartGuard name="la recuperación" fallback={null}>
      <MiniCard
        icon={HeartPulse}
        tone="coach"
        title="Recuperación"
        subtitle={recovery.summary}
        testId="recovery-card"
        onOpen={() => setOpen((v) => !v)}
        expanded={open}
        chip={
          <span className={`inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold ${CHIP[recovery.band]}`} data-testid="recovery-band">
            {RECOVERY_NOW_LABEL[recovery.band]}
          </span>
        }
        trailing={<ChevronDown size={15} strokeWidth={2.25} className={`text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
      >
        {open ? (
          <div className="flex flex-col gap-2">
            <dl className="flex flex-col gap-1.5">
              {recovery.rows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-3 text-[13px]">
                  <dt className="shrink-0 text-neutral-300">{row.label}</dt>
                  <dd className={`min-w-0 text-right ${INK[row.tone]}`}>{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[11px] leading-snug text-neutral-500">Solo informa: no cambia tu sesión. El calor, el café o dormir mal también mueven estas cifras.</p>
            <button type="button" onClick={onOpenScanner} className="min-h-9 text-center text-[13px] font-medium text-neutral-300 transition-colors hover:text-white" data-testid="recovery-scanner">
              Abrir el Escáner · Recuperación
            </button>
          </div>
        ) : undefined}
      </MiniCard>
    </PartGuard>
  );
}
