import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Heart } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { HR_GAP_MS, hrSummary, hrTrouble } from '../../engine/heartRate';
import { toLocalIsoDate } from '../../engine/periodization';
import { heartReference } from '../../engine/wodHeart';
import { gaugePosition, smoothBpm } from '../../engine/zoneGauge';
import { heartRate } from '../../lib/heartRateMonitor';
import { PartGuard } from '../shell/PartGuard';
import { ZONE_META } from '../shell/HeartZones';

/** El estado de la pulsera, actualizado en directo. */
export const useHeartRate = () => useSyncExternalStore(heartRate.subscribe, heartRate.snapshot, heartRate.snapshot);

/** La señal se ha parado: hace más de unos segundos de la última medición. */
const isStale = (now: number, lastAt: number | null) => lastAt !== null && now - lastAt >= HR_GAP_MS;

/**
 * El pulso que se pinta en el reloj. `connected` = hay pulsera; `bpm` = la lectura suavizada (ver `smoothBpm`), o null si no hay señal
 * ahora mismo (reconectando o sin lecturas desde hace unos segundos). Se actualiza con cada lectura y cada segundo.
 */
export function useShownBpm(): { connected: boolean; bpm: number | null } {
  const { status, bpm, now, session } = useHeartRate();
  const connected = status === 'connected' || status === 'reconnecting';
  const reading = connected && bpm !== null && status !== 'reconnecting' && !isStale(now, session.lastAt) ? bpm : null;
  const [shown, setShown] = useState<number | null>(reading);
  useEffect(() => {
    setShown((previous) => (reading === null ? null : smoothBpm(previous, reading)));
  }, [reading, now]);
  return { connected, bpm: reading === null ? null : (shown ?? reading) };
}

/** El pulso en la cinta fina del reloj: el número en blanco y el corazón del color de su zona. */
export function StripBpm() {
  const { connected, bpm } = useShownBpm();
  const reference = useReference();
  if (!connected) return null;
  const text = bpm === null ? '—' : String(Math.round(bpm));
  const zone = bpm === null ? null : ZONE_META[gaugePosition(bpm, reference).zone];
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold tabular-nums text-white" aria-label={zone ? `Pulso: ${text}, ${zone.name}` : `Pulso: ${text}`} data-testid="hr-strip">
      <Heart size={11} strokeWidth={3} aria-hidden="true" style={zone ? { color: zone.color } : undefined} fill={zone ? zone.color : 'none'} />
      {text}
    </span>
  );
}

/** Con qué máximo y reposo se reparten las zonas hoy: los mismos que usa la tarjeta del resultado. */
export function useReference() {
  return useMemo(() => heartReference(athleteRepository.getProfile(), toLocalIsoDate(new Date())), []);
}

const BUTTON = 'shrink-0 rounded-lg bg-white/10 px-3 py-2 text-[11px] font-semibold text-neutral-200 hover:bg-white/15';
const LINK = 'mt-1.5 block py-1 text-[11px] font-semibold text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-neutral-200 disabled:opacity-50';

function Panel() {
  const { status, error, device, bpm, session, connectedAt, rejected, rejectedAt, now, hidden } = useHeartRate();
  if (!heartRate.supported()) return null;
  const summary = hrSummary(session, now, hidden);

  if (status === 'connected' || status === 'reconnecting') {
    const stale = status === 'reconnecting' || isStale(now, session.lastAt);
    const trouble = status === 'connected' ? hrTrouble({ connectedAt, lastAt: session.lastAt, rejected, rejectedAt }, now) : null;
    const note =
      status === 'reconnecting'
        ? 'Se ha cortado · reconectando…'
        : trouble
          ? trouble
          : session.lastAt === null
          ? 'Esperando pulso…'
          : stale
            ? `Sin señal hace ${Math.round((now - session.lastAt) / 1000)} s`
            : null;
    return (
      <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-white/5 px-3 py-2" data-testid="hr-panel">
        <Heart size={18} strokeWidth={2.5} className={`shrink-0 ${stale || bpm === null ? 'text-neutral-500' : 'text-brand-orange'}`} aria-hidden="true" />
        <span className={`w-11 shrink-0 text-2xl font-bold tabular-nums leading-none ${stale || bpm === null ? 'text-neutral-500' : 'text-white'}`} data-testid="hr-bpm">
          {bpm === null || stale ? '—' : bpm}
        </span>
        <span className="min-w-0 flex-1 text-[11px] leading-snug text-neutral-400" data-testid="hr-notes">
          {note && <span className="block font-semibold text-neutral-200">{note}</span>}
          {summary.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </span>
        <button type="button" onClick={() => heartRate.disconnect()} className={BUTTON}>
          Parar
        </button>
      </div>
    );
  }

  return (
    <div className="mb-3 rounded-lg bg-white/5 px-3 py-2" data-testid="hr-panel">
      <div className="flex items-center gap-2.5">
        <Heart size={18} strokeWidth={2.5} className="shrink-0 text-neutral-500" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-xs font-semibold text-neutral-300">Pulso en directo (prueba)</span>
        <button type="button" onClick={() => void heartRate.connect()} disabled={status === 'connecting'} className={`${BUTTON} disabled:opacity-50`}>
          {status === 'connecting' ? 'Conectando…' : 'Conectar pulsera'}
        </button>
      </div>
      {status === 'error' && (
        <p className="mt-1.5 text-[11px] leading-snug text-warn" role="alert">
          {error === 'sin-pulso'
            ? `«${device ?? 'Ese aparato'}» no está ofreciendo el pulso. Actívalo en el reloj o la pulsera y vuelve a probar.`
            : 'No se ha podido conectar. Comprueba que el Bluetooth está encendido y que el reloj o la pulsera está emitiendo el pulso, y vuelve a probar.'}
        </p>
      )}
      <button type="button" onClick={() => void heartRate.connect({ all: true })} disabled={status === 'connecting'} className={LINK}>
        ¿No sale tu aparato? Ver todos los aparatos
      </button>
      {summary.length > 0 && (
        <p className="mt-1.5 text-[11px] leading-snug text-neutral-400" data-testid="hr-last">
          Última prueba: {summary.join(' · ')}
        </p>
      )}
    </div>
  );
}

/** La fila del reloj para conectar la pulsera (o un reloj que emita el pulso) y verlo. Si algo fallara, el reloj sigue entero. */
export function HeartRatePanel() {
  return (
    <PartGuard name="el pulso en directo" fallback={null}>
      <Panel />
    </PartGuard>
  );
}
