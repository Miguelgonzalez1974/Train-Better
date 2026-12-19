import type { AthleteProfile, SessionHistoryEntry } from '../data/athlete/types';
import { computeLevel } from './levelCategories';
import { allLiftFacts } from './liftFacts';
import { buildLiftScan } from './liftScan';
import { buildMoveScan } from './moveScan';
import { buildRecoveryScan, recoveryBody, recoveryDays } from './recoveryScan';
import { allWodFacts } from './wodFacts';
import { buildWodScan } from './wodScan';

/** Los cinco informes del Escáner. */
export type ScanChipId = 'wod' | 'movimientos' | 'fuerza' | 'recuperacion' | 'nivel';

/** El color de cada informe: bien, atención, mal, solo información o sin datos suficientes. */
export type ScanTone = 'good' | 'warn' | 'bad' | 'info' | 'none';

export interface ScanChipStatus {
  id: ScanChipId;
  tone: ScanTone;
  /** Una palabra o cifra corta para leerla con el lector de pantalla o bajo el icono. */
  note: string | null;
}

export interface ScanStatus {
  chips: ScanChipStatus[];
  /** Lo primero que ve el Escáner en ti, con el informe al que lleva y su color. Null si aún no ve nada. */
  headline: { text: string; chip: ScanChipId; tone: ScanTone } | null;
}

const NONE = (id: ScanChipId): ScanChipStatus => ({ id, tone: 'none', note: null });

/**
 * El estado de cada informe del Escáner (últimos 3 meses; la recuperación, 4 semanas) para la tarjeta del Dashboard: un color por informe y la frase de lo
 * más importante, en este orden: el movimiento que más te frena, la barra parada y el tipo de WOD donde más flojeas. Solo resume lo que ya calculan los
 * informes. Cada informe se calcula por separado: si uno falla, ese sale sin color y los demás siguen. Puro.
 */
export function scanStatus(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): ScanStatus {
  const guard = <T,>(fallback: T, run: () => T): T => {
    try {
      return run();
    } catch {
      return fallback;
    }
  };

  const wods = guard(null, () => allWodFacts(profile, history));
  const wodScan = guard(null, () => (wods ? buildWodScan(wods, todayIso, '3m') : null));
  const moveScan = guard(null, () => (wods ? buildMoveScan(wods, todayIso, '3m') : null));
  const liftScan = guard(null, () => buildLiftScan(allLiftFacts(profile, history), profile, history, todayIso, '3m'));

  const wod: ScanChipStatus = wodScan
    ? wodScan.weakest
      ? { id: 'wod', tone: 'warn', note: 'flojeas' }
      : Object.values(wodScan.rows).some((rows) => rows.some((r) => r.verdict === 'bien'))
        ? { id: 'wod', tone: 'good', note: 'bien' }
        : NONE('wod')
    : NONE('wod');

  const move: ScanChipStatus = moveScan
    ? moveScan.brakes > 0
      ? { id: 'movimientos', tone: 'bad', note: moveScan.brakes === 1 ? 'te frena 1' : `te frenan ${moveScan.brakes}` }
      : moveScan.watch > 0
        ? { id: 'movimientos', tone: 'warn', note: 'vigila' }
        : moveScan.bars.some((b) => b.items.some((i) => i.verdict === 'bien'))
          ? { id: 'movimientos', tone: 'good', note: 'bien' }
          : NONE('movimientos')
    : NONE('movimientos');

  const lift: ScanChipStatus = liftScan
    ? liftScan.lifts.some((l) => l.verdict === 'baja')
      ? { id: 'fuerza', tone: 'bad', note: 'baja' }
      : liftScan.lifts.some((l) => l.verdict === 'parado')
        ? { id: 'fuerza', tone: 'warn', note: 'parada' }
        : liftScan.lifts.some((l) => l.verdict === 'sube')
          ? { id: 'fuerza', tone: 'good', note: 'sube' }
          : NONE('fuerza')
    : NONE('fuerza');

  const recovery = guard<ScanChipStatus>(NONE('recuperacion'), () => {
    const scan = buildRecoveryScan(recoveryDays(profile, history, todayIso), recoveryBody(profile, todayIso, '4s'), todayIso, '4s');
    if (!scan.index) return NONE('recuperacion');
    const zone = scan.index.zone;
    return { id: 'recuperacion', tone: zone === 'alta' ? 'good' : zone === 'baja' ? 'bad' : 'info', note: String(scan.index.value) };
  });

  const level = guard<ScanChipStatus>(NONE('nivel'), () => {
    const snapshot = computeLevel({ profile, history, today: new Date(`${todayIso}T12:00:00`) });
    return snapshot.overall === null ? NONE('nivel') : { id: 'nivel', tone: 'info', note: String(Math.round(snapshot.overall)) };
  });

  let headline: ScanStatus['headline'] = null;
  if (moveScan?.top) headline = { text: `Te frena: ${moveScan.top.name} · ${moveScan.top.reason}`, chip: 'movimientos', tone: 'bad' };
  else if (liftScan?.stalled) headline = { text: liftScan.stalled.title, chip: 'fuerza', tone: 'warn' };
  else if (wodScan?.weakest) headline = { text: wodScan.weakest.title, chip: 'wod', tone: 'warn' };

  return { chips: [wod, move, lift, recovery, level], headline };
}
