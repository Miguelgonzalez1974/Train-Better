import { describe, expect, it, vi } from 'vitest';
import { clearIntervals, fetchNights, IntervalsError, loadIntervals, nightsFrom, saveIntervals } from './intervals';

const store = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};
const creds = { athleteId: 'i123', apiKey: 'clave-de-prueba' };
const reply = (status: number, body: unknown = []) => vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response);

describe('Intervals.icu', () => {
  it('guarda la clave en el dispositivo y la olvida al desconectar', () => {
    const s = store();
    expect(loadIntervals(s)).toBeNull();
    saveIntervals(creds, s);
    expect(loadIntervals(s)).toEqual(creds);
    clearIntervals(s);
    expect(loadIntervals(s)).toBeNull();
    s.setItem('train-better:intervals', 'basura');
    expect(loadIntervals(s)).toBeNull();
  });

  it('convierte la noche y descarta lo que no tiene sentido', () => {
    expect(
      nightsFrom([
        { id: '2026-11-29', sleepSecs: 17640, hrv: 43, restingHR: 48, weight: 83 },
        { id: '2026-11-28', weight: 83 },
        { id: '2026-11-27', sleepSecs: 0, hrv: 5, restingHR: 300 },
        { id: '2026-11-26', hrv: 51.27 },
        { id: 'hoy', hrv: 40 },
      ]),
    ).toEqual([
      { date: '2026-11-29', sleepHours: 4.9, hrv: 43, restingHr: 48 },
      { date: '2026-11-26', hrv: 51.3 },
    ]);
    expect(nightsFrom({ error: 'x' })).toEqual([]);
  });

  it('pide las fechas con la clave en la cabecera, sin ponerla en la dirección', async () => {
    const fetchFn = reply(200, [{ id: '2026-11-29', sleepSecs: 25200 }]);
    await expect(fetchNights(creds, '2026-11-01', '2026-11-29', fetchFn as unknown as typeof fetch)).resolves.toEqual([{ date: '2026-11-29', sleepHours: 7 }]);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://intervals.icu/api/v1/athlete/i123/wellness?oldest=2026-11-01&newest=2026-11-29');
    expect((init!.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa('API_KEY:clave-de-prueba')}`);
    expect(url).not.toContain('clave');
  });

  it('distingue una clave mala de un fallo de conexión', async () => {
    const problem = async (fetchFn: unknown, using = creds) => fetchNights(using, 'a', 'b', fetchFn as typeof fetch).catch((e: IntervalsError) => e.problem);
    expect(await problem(reply(401))).toBe('clave');
    expect(await problem(reply(403))).toBe('clave');
    expect(await problem(reply(500))).toBe('red');
    expect(await problem(vi.fn(async () => Promise.reject(new TypeError('sin red'))))).toBe('red');
    expect(await problem(reply(200), { athleteId: 'i1', apiKey: 'ñ€' })).toBe('clave');
  });
});
