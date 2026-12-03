/**
 * Mantiene la pantalla encendida hasta que se llame a la función que devuelve. El sistema suelta el permiso cuando la app pasa a segundo
 * plano, así que se vuelve a pedir al volver. Si el navegador no sabe o no deja (ahorro de batería), no pasa nada.
 */

type Sentinel = { release: () => Promise<void> };

export interface ScreenEnv {
  nav: { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } };
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
}

const browserEnv = (): ScreenEnv => ({ nav: navigator as unknown as ScreenEnv['nav'], doc: document });

export function keepScreenOn(env: ScreenEnv = browserEnv()): () => void {
  let sentinel: Sentinel | null = null;
  let done = false;
  const drop = (s: Sentinel) => void s.release().catch(() => undefined);
  const request = () => {
    if (done || env.doc.visibilityState !== 'visible') return;
    env.nav.wakeLock
      ?.request('screen')
      .then((s) => {
        if (done) return drop(s);
        if (sentinel) drop(sentinel);
        sentinel = s;
      })
      .catch(() => undefined);
  };
  env.doc.addEventListener('visibilitychange', request);
  request();
  return () => {
    done = true;
    env.doc.removeEventListener('visibilitychange', request);
    if (sentinel) drop(sentinel);
    sentinel = null;
  };
}
