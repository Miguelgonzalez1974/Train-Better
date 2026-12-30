import { useEffect, useState } from 'react';

const SELECTOR = '[data-blocking],[aria-modal="true"]';

/** ¿Hay una ventana encima (la tarjeta de la mañana, un modal)? Rex espera a que se cierre para no gastar lo que dice sin que lo veas. */
export function useBlockingOverlay(): boolean {
  const [blocked, setBlocked] = useState(() => typeof document !== 'undefined' && Boolean(document.querySelector(SELECTOR)));
  useEffect(() => {
    const check = () => setBlocked(Boolean(document.querySelector(SELECTOR)));
    check();
    const timer = window.setInterval(check, 400);
    return () => window.clearInterval(timer);
  }, []);
  return blocked;
}
