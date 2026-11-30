import { useSyncExternalStore } from 'react';
import { Check, Heart } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { toLocalIsoDate } from '../../engine/periodization';
import { coverageOf, dayHeart, MIN_COVERAGE } from '../../engine/wodHeart';
import { wodHeart } from '../../lib/wodHeartRecorder';
import { PartGuard } from '../shell/PartGuard';
import { useHeartRate } from './HeartRate';

/** El estado de la grabación del pulso, actualizado al momento. */
export const useWodHeart = () => useSyncExternalStore(wodHeart.subscribe, wodHeart.snapshot, wodHeart.snapshot);

const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg bg-white/5 px-1 py-2 text-center">
      <b className="num block text-xl font-bold leading-tight text-white">{value}</b>
      <span className="text-[11px] text-neutral-500">{label}</span>
    </div>
  );
}

function Card() {
  const state = useWodHeart();
  // Con la pulsera conectada se refresca cada segundo: así corre la cuenta atrás de la bajada.
  const { now, status } = useHeartRate();
  const todayIso = toLocalIsoDate(new Date());
  const stored = dayHeart(athleteRepository.getProfile().wodHeartLog, todayIso);
  const record = state.record?.date === todayIso ? state.record : stored[stored.length - 1];
  if (state.running || !record) return null;
  const measuring = state.recoveryUntil !== null && status === 'connected' ? Math.ceil((state.recoveryUntil - Math.max(now, record.updatedAt)) / 1000) : 0;
  const coverage = coverageOf(record);
  const longest = Math.max(1, ...record.zones);

  return (
    <section className="mb-3 rounded-lg bg-white/5 px-3 py-2.5" aria-label="Tu pulso en el WOD" data-testid="wod-heart">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-100">
          <Heart size={14} strokeWidth={2.5} className="text-brand-orange" aria-hidden="true" />
          Tu pulso en el WOD
        </p>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-good">
          <Check size={12} strokeWidth={3} aria-hidden="true" />
          Guardado
        </span>
      </div>
      <p className="text-[11px] text-neutral-500">
        {mmss(record.durationSec)} · {coverage >= 0.99 ? 'sin cortes' : `con señal el ${Math.round(coverage * 100)} % del tiempo`}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Figure value={String(record.avg)} label="media" />
        <Figure value={String(record.max)} label="máximo" />
        <Figure value={record.recovery === undefined ? '—' : `−${record.recovery}`} label="en 1 min" />
      </div>
      {measuring > 0 && (
        <p className="mt-2 rounded-lg border border-dashed border-white/25 px-2.5 py-1.5 text-[11px] leading-snug text-neutral-300" aria-live="polite">
          No desconectes: midiendo cuánto baja… <span className="num font-semibold">{mmss(Math.min(60, measuring))}</span>
        </p>
      )}
      <div className="mt-2">
        {[5, 4, 3, 2, 1].map((zone) => {
          const seconds = record.zones[zone - 1] ?? 0;
          return (
            <div key={zone} className="mt-1 grid grid-cols-[1.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-[11px] text-neutral-400">
              <span>Z{zone}</span>
              <span>
                <span className="block h-1.5 rounded-full bg-brand-orange" style={{ width: `${(seconds / longest) * 100}%` }} />
              </span>
              <span className="num text-right text-neutral-300">{mmss(seconds)}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-neutral-500">
        Zonas con máximo de {record.maxRef} y reposo de {record.rest}.
        {coverage < MIN_COVERAGE && ' Poca señal: con este WOD no calculo la energía.'}
      </p>
    </section>
  );
}

/** El resumen del pulso del último WOD de hoy, dentro del cronómetro. Si algo fallara, el cronómetro sigue entero. */
export function WodHeartCard() {
  return (
    <PartGuard name="el pulso del WOD" fallback={null}>
      <Card />
    </PartGuard>
  );
}
