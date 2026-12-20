import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AthleteProfile, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { scanHeaders } from '../../engine/scanHeaders';
import { PartGuard } from '../shell/PartGuard';
import { REPORT_NAME, ScanGlobal } from './ScanHeader';
import { ScanLiftPanel } from './ScanLiftPanel';
import { ScanMovePanel } from './ScanMovePanel';
import { ScanRecoveryPanel } from './ScanRecoveryPanel';
import { ScanWodPanel } from './ScanWodPanel';

export type ScanChip = 'wod' | 'movimientos' | 'fuerza' | 'recuperacion' | 'nivel';
/** Lo que puede estar abierto en el Escáner: la pantalla global o uno de los cinco informes. */
export type ScanView = ScanChip | 'global';

/**
 * La pantalla «Escáner»: la global (las cinco cabeceras, de lo más urgente a lo menos) y, al tocar una, su informe. La flecha de un informe vuelve a la global si
 * vienes de ella; si lo abriste directo desde un icono del Dashboard, cierra.
 */
export function ScannerScreen({
  view,
  onView,
  onClose,
  headline,
  profile,
  history,
  todayIso,
  liftExtra,
  level,
  onCreateWorkGoal,
}: {
  view: ScanView;
  onView: (view: ScanView) => void;
  onClose: () => void;
  /** La frase de lo primero que ha visto la app en ti (la de la minitarjeta); null si aún no ve nada. */
  headline: string | null;
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  todayIso: string;
  /** Lo que va plegado en «Fuerza»: bajo «Equilibrio» y en «Respuesta». */
  liftExtra: { balance: ReactNode; response: ReactNode };
  level: ReactNode;
  /** «Trabajarlo» en el detalle de un movimiento. */
  onCreateWorkGoal: (goal: Goal) => void;
}) {
  const [fromGlobal, setFromGlobal] = useState(false);
  const headers = useMemo(() => (view === 'global' ? scanHeaders(profile, history, todayIso) : []), [view, profile, history, todayIso]);

  if (view === 'global') {
    return (
      <div data-testid="scanner-screen">
        <PartGuard name="la pantalla global del Escáner" fallback={<p className="rounded-2xl bg-white/[0.03] p-4 text-sm text-neutral-400">El Escáner no se ha podido mostrar ahora.</p>}>
          <ScanGlobal
            headers={headers}
            headline={headline}
            onOpen={(chip) => {
              setFromGlobal(true);
              onView(chip);
            }}
          />
        </PartGuard>
      </div>
    );
  }

  const back = () => {
    if (fromGlobal) {
      setFromGlobal(false);
      onView('global');
    } else {
      onClose();
    }
  };
  return (
    <div className="flex flex-col gap-3" data-testid="scanner-screen">
      <div className="flex items-center gap-2">
        <button type="button" onClick={back} aria-label={fromGlobal ? 'Volver al resumen del Escáner' : 'Cerrar el Escáner'} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white" data-testid="scanner-back">
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        <p className="text-base font-bold text-white">{REPORT_NAME[view]}</p>
      </div>
      <PartGuard key={view} name={`el informe ${view} del Escáner`} fallback={<p className="rounded-2xl bg-white/[0.03] p-4 text-sm text-neutral-400">Este informe no se ha podido mostrar. Prueba con otro.</p>}>
        {view === 'wod' ? (
          <ScanWodPanel profile={profile} history={history} todayIso={todayIso} onCreateWorkGoal={onCreateWorkGoal} />
        ) : view === 'movimientos' ? (
          <ScanMovePanel profile={profile} history={history} todayIso={todayIso} onCreateWorkGoal={onCreateWorkGoal} />
        ) : view === 'fuerza' ? (
          <ScanLiftPanel profile={profile} history={history} todayIso={todayIso} extra={liftExtra} />
        ) : view === 'recuperacion' ? (
          <ScanRecoveryPanel profile={profile} history={history} todayIso={todayIso} />
        ) : (
          level
        )}
      </PartGuard>
    </div>
  );
}
