import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSkippedSession, writeSkippedSession } from './skippedSession';

describe('«Hoy no la hago»', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('guarda el día dejado de lado y se puede deshacer', () => {
    expect(readSkippedSession()).toBeNull();
    writeSkippedSession('2026-12-12');
    expect(readSkippedSession()).toBe('2026-12-12');
    writeSkippedSession(null);
    expect(readSkippedSession()).toBeNull();
  });
});
