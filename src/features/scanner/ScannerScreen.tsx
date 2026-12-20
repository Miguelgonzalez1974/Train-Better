import type { ReactNode } from 'react';
import type { AthleteProfile, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { ChipTabs } from '../shell/ChipTabs';
import { PartGuard } from '../shell/PartGuard';
import { ScanLiftPanel } from './ScanLiftPanel';
import { ScanMovePanel } from './ScanMovePanel';
import { ScanRecoveryPanel } from './ScanRecoveryPanel';
import { ScanWodPanel } from './ScanWodPanel';

export type ScanChip = 'wod' | 'movimientos' | 'fuerza' | 'recuperacion' | 'nivel';

const CHIPS: { id: ScanChip; label: string }[] = [
  { id: 'wod', label: 'WOD' },
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'fuerza', label: 'Fuerza' },
  { id: 'recuperacion', label: 'Recuperación' },
  { id: 'nivel', label: 'Nivel' },
];

/** La pantalla «Escáner»: los informes de lo que la app ve en ti, uno por chip. */
export function ScannerScreen({
  chip,
  onChip,
  profile,
  history,
  todayIso,
  liftExtra,
  level,
  onCreateWorkGoal,
}: {
  chip: ScanChip;
  onChip: (chip: ScanChip) => void;
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  todayIso: string;
  /** Lo que va plegado en «Fuerza»: bajo «Equilibrio» y en «Respuesta». */
  liftExtra: { balance: ReactNode; response: ReactNode };
  level: ReactNode;
  /** «Trabajarlo» en el detalle de un movimiento. */
  onCreateWorkGoal: (goal: Goal) => void;
}) {
  return (
    <div className="flex flex-col gap-3" data-testid="scanner-screen">
      <ChipTabs items={CHIPS} active={chip} onChange={onChip} label="Informes del Escáner" twoRows />
      <PartGuard key={chip} name={`el informe ${chip} del Escáner`} fallback={<p className="rounded-2xl bg-white/[0.03] p-4 text-sm text-neutral-400">Este informe no se ha podido mostrar. Prueba con otro.</p>}>
        {chip === 'wod' ? (
          <ScanWodPanel profile={profile} history={history} todayIso={todayIso} onCreateWorkGoal={onCreateWorkGoal} />
        ) : chip === 'movimientos' ? (
          <ScanMovePanel profile={profile} history={history} todayIso={todayIso} onCreateWorkGoal={onCreateWorkGoal} />
        ) : chip === 'fuerza' ? (
          <ScanLiftPanel profile={profile} history={history} todayIso={todayIso} extra={liftExtra} />
        ) : chip === 'recuperacion' ? (
          <ScanRecoveryPanel profile={profile} history={history} todayIso={todayIso} />
        ) : (
          level
        )}
      </PartGuard>
    </div>
  );
}
