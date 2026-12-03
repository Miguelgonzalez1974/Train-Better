import { describe, expect, it, vi } from 'vitest';
import { keepScreenOn, type ScreenEnv } from './keepScreenOn';

function setup() {
  let visible: DocumentVisibilityState = 'visible';
  const listeners = new Set<() => void>();
  const releases: ReturnType<typeof vi.fn>[] = [];
  const request = vi.fn(async () => {
    const release = vi.fn(async () => undefined);
    releases.push(release);
    return { release };
  });
  const env = {
    nav: { wakeLock: { request } },
    doc: {
      get visibilityState() {
        return visible;
      },
      addEventListener: (_: string, fn: () => void) => void listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => void listeners.delete(fn),
    },
  } as unknown as ScreenEnv;
  const show = (state: DocumentVisibilityState) => {
    visible = state;
    listeners.forEach((fn) => fn());
  };
  return { env, request, releases, listeners, show };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('mantener la pantalla encendida', () => {
  it('pide el permiso, lo vuelve a pedir al volver a la app y lo suelta al acabar', async () => {
    const { env, request, releases, listeners, show } = setup();
    const release = keepScreenOn(env);
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    show('hidden');
    expect(request).toHaveBeenCalledTimes(1);
    show('visible');
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    release();
    expect(releases[1]).toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it('si se acaba antes de que llegue el permiso, lo suelta en cuanto llega', async () => {
    const { env, releases } = setup();
    keepScreenOn(env)();
    await settle();
    expect(releases[0]).toHaveBeenCalled();
  });

  it('sin soporte no pasa nada', () => {
    const { env } = setup();
    expect(() => keepScreenOn({ ...env, nav: {} })()).not.toThrow();
  });
});
