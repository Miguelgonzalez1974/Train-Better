import { useMemo } from 'react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { WodHeartRecord } from '../../data/athlete/types';
import { RECOVERY_LABEL, recoveryAverage, recoveryBand, recoveryVsAverage, type RecoveryBand } from '../../engine/heartRecovery';

/** El color de cada nombre: lo bueno en verde, lo poco en ámbar y lo normal sin color. */
const TONE: Record<RecoveryBand, string> = { poca: 'text-warn', normal: 'text-neutral-200', buena: 'text-good', 'muy-buena': 'text-good' };

/** El nombre de la recuperación de un WOD («Buena»), con su color. */
export function RecoveryWord({ drop }: { drop: number }) {
  const band = recoveryBand(drop);
  return (
    <span className={`font-semibold ${TONE[band]}`} data-testid="recovery-word">
      {RECOVERY_LABEL[band]}
    </span>
  );
}

/** Tu media frente a la de hoy, leída del registro guardado. */
export function useRecoveryCompare(record: WodHeartRecord): string | null {
  return useMemo(() => {
    if (record.recovery === undefined) return null;
    return recoveryVsAverage(record.recovery, recoveryAverage(athleteRepository.getProfile().wodHeartLog, record));
  }, [record]);
}

/**
 * «Recuperas −28 en 1 min · Buena» y, con media, lo que va frente a ella. Sin la bajada medida, dice que no se pudo medir.
 * `explain`: añade lo que significa la cifra (para el detalle).
 */
export function RecoveryLine({ record, explain = false }: { record: WodHeartRecord; explain?: boolean }) {
  const compare = useRecoveryCompare(record);
  if (record.recovery === undefined) return <span className="text-neutral-500">Recuperación sin medir</span>;
  return (
    <span data-testid="recovery-line">
      Recuperas <span className="num font-semibold text-white">−{record.recovery} en 1 min</span> · <RecoveryWord drop={record.recovery} />
      {compare && <span className="text-neutral-400"> · {compare}</span>}
      {explain && <span className="mt-1 block text-[11px] leading-snug text-neutral-500">Pulsaciones que baja tu corazón en el minuto después de parar. Más bajada, mejor recuperas.</span>}
    </span>
  );
}
