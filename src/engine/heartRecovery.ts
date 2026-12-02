/**
 * LA RECUPERACIÓN DEL PULSO: cuántas pulsaciones baja el corazón en el minuto siguiente a parar el cronómetro (`WodHeartRecord.recovery`). Más
 * bajada, mejor recuperas. Aquí solo se le pone nombre a la cifra y se compara con tu media; NO entra en la energía ni en la preparación. Puro.
 *
 * Los tramos son los habituales para una bajada a 1 minuto (menos de 12 es poca; de 12 a 19, normal; de 20 a 29, buena; desde 30, muy buena). Son
 * orientativos: una pulsera óptica tras mover una barra mide peor que una banda de pecho, así que lo que más cuenta es compararte contigo.
 */
import type { WodHeartRecord } from '../data/athlete/types';

export type RecoveryBand = 'poca' | 'normal' | 'buena' | 'muy-buena';

/** Desde cuántas pulsaciones de bajada empieza cada nombre. */
export const RECOVERY_FROM: Record<RecoveryBand, number> = { poca: 0, normal: 12, buena: 20, 'muy-buena': 30 };
export const RECOVERY_LABEL: Record<RecoveryBand, string> = { poca: 'Poca', normal: 'Normal', buena: 'Buena', 'muy-buena': 'Muy buena' };

/** El nombre de una bajada de pulso en 1 minuto. */
export function recoveryBand(drop: number): RecoveryBand {
  if (drop >= RECOVERY_FROM['muy-buena']) return 'muy-buena';
  if (drop >= RECOVERY_FROM.buena) return 'buena';
  if (drop >= RECOVERY_FROM.normal) return 'normal';
  return 'poca';
}

/** Cuántos WODs anteriores hacen falta para hablar de «tu media». */
export const MIN_FOR_AVERAGE = 3;
/** De cuántos WODs anteriores sale la media. */
export const AVERAGE_OF = 8;

/** Tu media de bajada en los WODs anteriores a `record` (hasta los últimos 8, sin borrados ni sin medir); null con menos de 3. */
export function recoveryAverage(log: WodHeartRecord[] | undefined, record: Pick<WodHeartRecord, 'startedAt'>): { avg: number; n: number } | null {
  const before = (log ?? [])
    .filter((r) => !r.deleted && r.recovery !== undefined && r.startedAt < record.startedAt)
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-AVERAGE_OF);
  if (before.length < MIN_FOR_AVERAGE) return null;
  return { avg: Math.round(before.reduce((sum, r) => sum + (r.recovery ?? 0), 0) / before.length), n: before.length };
}

/** Frase corta sobre cómo va frente a tu media: «3 más que tu media (−24)»; null sin media o con la misma cifra. */
export function recoveryVsAverage(drop: number, average: { avg: number } | null): string | null {
  if (!average) return null;
  const diff = drop - average.avg;
  if (diff === 0) return `justo tu media (−${average.avg})`;
  return `${Math.abs(diff)} ${diff > 0 ? 'más' : 'menos'} que tu media (−${average.avg})`;
}
