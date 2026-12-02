import { useEffect, useSyncExternalStore } from 'react';
import { Check, Heart } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { toLocalIsoDate } from '../../engine/periodization';
import { coverageOf, dayHeart, heartClock, MIN_COVERAGE } from '../../engine/wodHeart';
import { wodHeart } from '../../lib/wodHeartRecorder';
import { ZoneRows } from '../shell/HeartZones';
import { RecoveryLine } from '../shell/HeartRecovery';
import { HeartCurve } from '../shell/HeartCurve';
import { isFullCurve } from '../../engine/heartRecovery';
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
  // Pasados los 5 minutos de la curva, se cierra aunque la pulsera no mande otra lectura.
  useEffect(() => {
    if (state.curveUntil !== null && now >= state.curveUntil) wodHeart.tick();
  }, [now, state.curveUntil]);
  const todayIso = toLocalIsoDate(new Date());
  const stored = dayHeart(athleteRepository.getProfile().wodHeartLog, todayIso);
  const record = stored[stored.length - 1];
  if (state.running || !record) return null;
  const measuring = state.recoveryUntil !== null && status === 'connected' ? Math.ceil((state.recoveryUntil - Math.max(now, record.updatedAt)) / 1000) : 0;
  const curveLeft = state.curveUntil !== null && status === 'connected' ? Math.ceil((state.curveUntil - now) / 1000) : 0;
  const coverage = coverageOf(record);

  return (
    <section className="mb-3 rounded-lg bg-white/5 px-3 py-2.5" aria-label="Tu pulso en el WOD" data-testid="wod-heart">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-100">
          <Heart size={14} strokeWidth={2.5} className="text-brand-orange" aria-hidden="true" />
          <span>{record.label ?? 'Tu pulso en el WOD'}</span>
          {heartClock(record.startedAt) && <span className="num font-normal text-neutral-400">· {heartClock(record.startedAt)}</span>}
        </p>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-good">
          <Check size={12} strokeWidth={3} aria-hidden="true" />
          Guardado
        </span>
      </div>
      <p className="text-[11px] text-neutral-500">
        duró {mmss(record.durationSec)} · {coverage >= 0.99 ? 'sin cortes' : `con señal el ${Math.round(coverage * 100)} % del tiempo`}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Figure value={String(record.avg)} label="media" />
        <Figure value={String(record.max)} label="máximo" />
        <Figure value={record.recovery === undefined ? '—' : `−${record.recovery}`} label="recuperación a 1 min" />
      </div>
      {record.recovery !== undefined && (
        <p className="mt-2 text-xs text-neutral-300">
          <RecoveryLine record={record} explain />
        </p>
      )}
      {measuring > 0 && (
        <p className="mt-2 rounded-lg border border-dashed border-white/25 px-2.5 py-1.5 text-[11px] leading-snug text-neutral-300" aria-live="polite">
          No desconectes: midiendo cuánto baja… <span className="num font-semibold">{mmss(Math.min(60, measuring))}</span>
        </p>
      )}
      {measuring <= 0 && curveLeft > 0 && (
        <p className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-dashed border-white/25 px-2.5 py-1.5 text-[11px] leading-snug text-neutral-300" aria-live="polite" data-testid="curve-measuring">
          <span>
            Midiendo tu curva de recuperación… <span className="num font-semibold">{mmss(Math.min(300, curveLeft))}</span>
          </span>
          <button type="button" onClick={() => wodHeart.stopMeasuring()} className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold text-neutral-100 hover:bg-white/15">
            Terminar ya
          </button>
        </p>
      )}
      {isFullCurve(record.after) && (
        <div className="mt-2">
          <p className="mb-1 text-[11px] text-neutral-400">Tu bajada en 5 minutos</p>
          <HeartCurve record={record} figures={false} />
        </div>
      )}
      <div className="mt-2">
        <ZoneRows record={record} />
      </div>
      <p className="mt-2 text-[11px] leading-snug text-neutral-500">
        Según tu máximo de {record.maxRef} y reposo de {record.rest}.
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
