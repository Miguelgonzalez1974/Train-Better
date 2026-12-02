import { useEffect, useState } from 'react';
import type { StrapDay } from '../../engine/strapDay';
import { fetchStrapDay, loadIntervals } from '../../lib/intervals';

/** Lo último leído de cada día: al volver a un día no se queda en blanco mientras se vuelve a pedir. */
const lastRead = new Map<string, StrapDay>();
/** Para no repetir la petición cada vez que se vuelve a la app. */
const MIN_GAP_MS = 60_000;

/**
 * Lo que ha medido la pulsera en `dateIso` (actividades y pasos, vía Intervals); null si no está conectada o aún no ha llegado. Hoy se vuelve a leer cada
 * `refreshMs` y al volver a la app (tras abrir Zepp para sincronizar). Si Intervals falla, se queda con lo último que había y no molesta.
 */
export function useStrapDay(dateIso: string, refreshMs: number | null): StrapDay | null {
  const [day, setDay] = useState<StrapDay | null>(() => lastRead.get(dateIso) ?? null);

  useEffect(() => {
    const credentials = loadIntervals();
    setDay(lastRead.get(dateIso) ?? null);
    if (!credentials) return;
    let cancelled = false;
    let last = 0;
    const load = () => {
      if (Date.now() - last < MIN_GAP_MS) return;
      last = Date.now();
      fetchStrapDay(credentials, dateIso)
        .then((read) => {
          lastRead.set(dateIso, read);
          if (!cancelled) setDay(read);
        })
        .catch(() => undefined);
    };
    load();
    const timer = refreshMs ? window.setInterval(load, refreshMs) : null;
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [dateIso, refreshMs]);

  return day;
}
