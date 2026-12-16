import { useEffect, useRef } from 'react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { hoursText } from '../../engine/energy';
import { lacksStrapMeasure, toppedUpCheck } from '../../engine/strapTopUp';
import { fetchNights, loadIntervals } from '../../lib/intervals';
import { toast } from '../../lib/toast';

/** Entre dos preguntas a Intervals, al volver a la app. */
const EVERY_MS = 5 * 60 * 1000;

const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Al abrir la app, y al volver a ella, si al check-in de hoy le faltan las horas de sueño, el pulso o la HRV y hay pulsera, los pide y los añade (ver
 * `engine/strapTopUp.ts`). No rehace la sesión del día: que el WOD cambie solo, por detrás, sería peor que el hueco. Si Intervals no
 * contesta, se calla y lo vuelve a intentar la próxima vez.
 */
export function useStrapTopUp(enabled: boolean, onAdded: () => void): void {
  const done = useRef(onAdded);
  done.current = onAdded;
  const askedAt = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    async function run() {
      const credentials = loadIntervals();
      if (!credentials || Date.now() - askedAt.current < EVERY_MS) return;
      const todayIso = localIso(new Date());
      const check = athleteRepository.getProfile().readinessLog?.find((c) => c.date === todayIso);
      if (!check || !lacksStrapMeasure(check)) return;
      askedAt.current = Date.now();
      const nights = await fetchNights(credentials, todayIso, todayIso).catch(() => []);
      const night = nights.find((n) => n.date === todayIso);
      if (!alive || !night) return;
      // Se relee: mientras llegaba la respuesta ha podido cambiar.
      const next = toppedUpCheck(athleteRepository.getProfile(), athleteRepository.getHistory(), night);
      if (!next) return;
      const before = athleteRepository.getProfile().readinessLog?.find((c) => c.date === todayIso);
      athleteRepository.saveReadinessCheck(next);
      const added = [
        before?.sleepHours === undefined && next.sleepHours !== undefined ? `${hoursText(next.sleepHours)} de sueño` : null,
        before?.hrv === undefined && next.hrv !== undefined ? `HRV ${Math.round(next.hrv)} ms` : null,
        before?.restingHr === undefined && next.restingHr !== undefined ? `pulso ${next.restingHr}` : null,
      ].filter(Boolean);
      toast.show(`De tu pulsera, añadido al check-in: ${added.join(', ')}`, { id: 'strap-top-up', ttlMs: 6000 });
      done.current();
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    void run();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);
}
