import type { ReactNode } from 'react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { ChipTabs } from '../shell/ChipTabs';
import { PartGuard } from '../shell/PartGuard';
import { ScanLiftPanel } from './ScanLiftPanel';
import { ScanWodPanel } from './ScanWodPanel';

export type ScanChip = 'wod' | 'fuerza' | 'nivel';

const CHIPS: { id: ScanChip; label: string }[] = [
  { id: 'wod', label: 'WOD' },
  { id: 'fuerza', label: 'Fuerza' },
  { id: 'nivel', label: 'Nivel' },
];

/** La pantalla «Escáner»: los informes de lo que la app ve en ti, uno por chip. */
export function ScannerScreen({
  chip,
  onChip,
  profile,
  history,
  todayIso,
  wodExtra,
  liftExtra,
  level,
}: {
  chip: ScanChip;
  onChip: (chip: ScanChip) => void;
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  todayIso: string;
  /** Lo que va plegado al final de «WOD» y de «Fuerza». */
  wodExtra: ReactNode;
  liftExtra: ReactNode;
  level: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3" data-testid="scanner-screen">
      <ChipTabs items={CHIPS} active={chip} onChange={onChip} label="Informes del Escáner" />
      <PartGuard key={chip} name={`el informe ${chip} del Escáner`} fallback={<p className="rounded-2xl bg-white/[0.03] p-4 text-sm text-neutral-400">Este informe no se ha podido mostrar. Prueba con otro.</p>}>
        {chip === 'wod' ? <ScanWodPanel profile={profile} history={history} todayIso={todayIso} extra={wodExtra} /> : chip === 'fuerza' ? <ScanLiftPanel profile={profile} history={history} todayIso={todayIso} extra={liftExtra} /> : level}
      </PartGuard>
    </div>
  );
}
