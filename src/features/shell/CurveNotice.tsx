import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Activity, AlertTriangle, Check, X } from 'lucide-react';
import { CURVE_SEC } from '../../engine/heartRecovery';
import { heartRate } from '../../lib/heartRateMonitor';
import { keepScreenOn } from '../../lib/keepScreenOn';
import { wodHeart, type CurveNote } from '../../lib/wodHeartRecorder';

/**
 * Los avisos de la curva de recuperación. Al parar el reloj del WOD con la pulsera conectada se miden 5 minutos: mientras tanto hay que
 * tener la app delante (de eso se encarga `CurveKeeper`, que deja la pantalla encendida) y aquí se dice. Al acabar, si ha salido o por qué no.
 */

const useRecorder = () => useSyncExternalStore(wodHeart.subscribe, wodHeart.snapshot, wodHeart.snapshot);

const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Sin nada que pintar: mientras se mide la curva, la pantalla no se apaga y la medición se cierra a su hora aunque la pulsera calle. */
export function CurveKeeper() {
  const measuring = useRecorder().curveUntil !== null;
  useEffect(() => {
    if (!measuring) return;
    const release = keepScreenOn();
    const timer = window.setInterval(() => wodHeart.tick(), 1000);
    return () => {
      window.clearInterval(timer);
      release();
    };
  }, [measuring]);
  return null;
}

export function curveNoteText(note: CurveNote): string {
  if (note.kind === 'saved') return 'Curva de recuperación guardada. La ves en el Dashboard, bajo la línea del pulso.';
  if (note.kind === 'partial') return `Recuperación guardada hasta el ${mmss(note.sec)}: después no llegó pulso. La ves en el Dashboard.`;
  if (note.kind === 'empty') return 'No ha salido la curva: no llegó pulso después de parar. Deja la app abierta y la pulsera puesta.';
  return 'No he podido empezar la curva: al parar no llegaba pulso de la pulsera.';
}

/** Cuántos avisos hay puestos en el reloj (su panel o su cinta): mientras haya alguno, el de la página sobra y quedaría tapado. */
let onClock = 0;
const clockListeners = new Set<() => void>();
const clockStore = {
  subscribe(fn: () => void) {
    clockListeners.add(fn);
    return () => void clockListeners.delete(fn);
  },
  count: () => onClock,
  add(n: number) {
    onClock += n;
    clockListeners.forEach((fn) => fn());
  },
};

/**
 * `page`: la franja de arriba de las pestañas. `card`: dentro del panel del reloj. `strip`: debajo de la cinta del reloj cerrado. `clock`:
 * una línea en el reloj a pantalla completa (sin botones, para no cortar la medición de un toque sin querer).
 */
export function CurveNotice({ variant }: { variant: 'page' | 'card' | 'strip' | 'clock' }) {
  const state = useRecorder();
  const takenByClock = useSyncExternalStore(clockStore.subscribe, clockStore.count, clockStore.count) > 0;
  useEffect(() => {
    if (variant !== 'card' && variant !== 'strip') return;
    clockStore.add(1);
    return () => clockStore.add(-1);
  }, [variant]);
  const [now, setNow] = useState(() => Date.now());
  const measuring = state.curveUntil !== null;
  useEffect(() => {
    if (!measuring) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [measuring]);
  const status = useSyncExternalStore(heartRate.subscribe, () => heartRate.snapshot().status, () => heartRate.snapshot().status);

  if (variant === 'page' && takenByClock) return null;
  const box = variant === 'clock' ? 'relative z-10 shrink-0' : variant === 'strip' ? '' : 'mb-3';
  const size = variant === 'clock' ? 'text-sm landscape:text-xs' : 'text-xs';
  // La cinta flota sobre la página: su aviso necesita fondo propio.
  const wrap = (content: ReactNode) => (variant === 'strip' ? <div className="mx-auto mt-1.5 max-w-2xl rounded-xl bg-brand-surface shadow-lg shadow-black/40">{content}</div> : content);

  if (state.curveUntil !== null) {
    const left = Math.max(0, Math.min(CURVE_SEC, Math.ceil((state.curveUntil - now) / 1000)));
    const lost = status !== 'connected';
    return wrap(
      <div className={`${box} flex items-center gap-2.5 rounded-xl border px-3 py-2 ${lost ? 'border-warn/40 bg-warn/10' : 'border-info/40 bg-info/10'} ${size}`} role="status" data-testid="curve-measuring">
        {lost ? <AlertTriangle size={16} strokeWidth={2.5} className="shrink-0 text-warn" aria-hidden="true" /> : <Activity size={16} strokeWidth={2.5} className="shrink-0 animate-pulse text-info motion-reduce:animate-none" aria-hidden="true" />}
        <p className="min-w-0 flex-1 leading-snug text-neutral-300">
          <span className="block font-semibold text-white">
            Recogiendo datos para tu curva de recuperación · <span className="num">{mmss(left)}</span>
          </span>
          <span className={variant === 'clock' ? 'landscape:hidden' : variant === 'strip' && !lost ? '[@media(max-height:500px)]:hidden' : ''}>{lost ? 'Sin señal de la pulsera: acércala al móvil.' : 'Deja la app abierta y la pulsera puesta.'}</span>
        </p>
        {variant !== 'clock' && (
          <button type="button" onClick={() => wodHeart.stopMeasuring()} className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold text-neutral-100 hover:bg-white/15">
            Terminar ya
          </button>
        )}
      </div>,
    );
  }

  const note = state.curveNote;
  if (!note) return null;
  const good = note.kind === 'saved';
  return wrap(
    <div className={`${box} flex items-center gap-2.5 rounded-xl border px-3 py-2 ${good ? 'border-good/30 bg-good/10' : 'border-warn/40 bg-warn/10'} ${size}`} role="status" data-testid="curve-end">
      {good ? <Check size={16} strokeWidth={3} className="shrink-0 text-good" aria-hidden="true" /> : <AlertTriangle size={16} strokeWidth={2.5} className="shrink-0 text-warn" aria-hidden="true" />}
      <p className="min-w-0 flex-1 leading-snug text-white">{curveNoteText(note)}</p>
      <button type="button" onClick={() => wodHeart.dismissCurveNote()} aria-label="Cerrar aviso" className="shrink-0 text-neutral-400 hover:text-white">
        <X size={16} aria-hidden="true" />
      </button>
    </div>,
  );
}
