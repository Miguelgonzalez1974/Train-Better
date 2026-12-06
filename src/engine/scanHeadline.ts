import type { AthleteProfile, SessionHistoryEntry } from '../data/athlete/types';
import { allLiftFacts } from './liftFacts';
import { buildLiftScan } from './liftScan';
import { buildMoveScan } from './moveScan';
import { allWodFacts } from './wodFacts';
import { buildWodScan } from './wodScan';

/**
 * La frase de la tarjeta «Escáner» del Dashboard: lo primero que ve la app en ti, en una línea. Sale de los mismos informes de los chips (los
 * últimos 3 meses), en este orden: el movimiento que más te frena, la barra que está parada y el tipo de WOD donde más flojeas. Null si
 * todavía no ve nada (la tarjeta enseña entonces qué mira). Nunca rompe el Dashboard: ante cualquier fallo, null. Puro.
 */
export function scanHeadline(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): string | null {
  try {
    const wods = allWodFacts(profile, history);
    const move = buildMoveScan(wods, todayIso, '3m').top;
    if (move) return `Te frena: ${move.name} · ${move.reason}`;
    const lift = buildLiftScan(allLiftFacts(profile, history), profile, history, todayIso, '3m').stalled;
    if (lift) return lift.title;
    const wod = buildWodScan(wods, todayIso, '3m').weakest;
    return wod ? wod.title : null;
  } catch {
    return null;
  }
}
