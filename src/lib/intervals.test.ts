import { describe, expect, it, vi } from 'vitest';
import { activitiesFrom, clearIntervals, fetchNights, fetchStrapDay, IntervalsError, loadIntervals, nightsFrom, saveIntervals, stepsFrom } from './intervals';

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

describe('las actividades y los pasos de la pulsera', () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: 'i1', start_date_local: '2026-12-02T10:24:00', name: 'Morning Entrenamiento', moving_time: 2549, average_heartrate: 122, max_heartrate: 151, trimp: 55.3, ...over });

  it('lee la hora, la duración, el pulso y la carga, y descarta lo que no sirve', () => {
    expect(activitiesFrom([row(), {}, row({ start_date_local: undefined }), row({ id: 'i2', moving_time: 20 }), row({ id: 'i3', average_heartrate: 900, trimp: undefined, hr_load: 12, moving_time: undefined, elapsed_time: 480 })])).toEqual([
      { id: 'i1', date: '2026-12-02', startHour: 10.4, minutes: 42.5, avgHr: 122, maxHr: 151, trimp: 55.3, name: 'Morning Entrenamiento' },
      { id: 'i3', date: '2026-12-02', startHour: 10.4, minutes: 8, avgHr: null, maxHr: 151, trimp: 12, name: 'Morning Entrenamiento' },
    ]);
    expect(activitiesFrom({ error: 'x' })).toEqual([]);
  });

  it('lee los pasos del día pedido', () => {
    expect(stepsFrom([{ id: '2026-12-01', steps: 2764 }, { id: '2026-12-02', steps: 3099 }], '2026-12-02')).toBe(3099);
    expect(stepsFrom([{ id: '2026-12-02' }], '2026-12-02')).toBeNull();
    expect(stepsFrom([{ id: '2026-12-02', steps: 0 }], '2026-12-02')).toBeNull();
    expect(stepsFrom('nada', '2026-12-02')).toBeNull();
  });

  it('pide las actividades y los pasos con la clave en la cabecera y se queda con las del día', async () => {
    const fetchFn = vi.fn(async (url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => (url.includes('/activities') ? [row(), row({ id: 'ayer', start_date_local: '2026-12-01T18:00:00' })] : [{ id: '2026-12-02', steps: 3099 }]),
    }) as Response);
    const day = await fetchStrapDay(creds, '2026-12-02', fetchFn as unknown as typeof fetch);
    expect(day).toMatchObject({ date: '2026-12-02', steps: 3099 });
    expect(day.activities.map((a) => a.id)).toEqual(['i1']);
    const urls = fetchFn.mock.calls.map(([url]) => url).sort();
    expect(urls).toEqual([
      'https://intervals.icu/api/v1/athlete/i123/activities?oldest=2026-12-02&newest=2026-12-02',
      'https://intervals.icu/api/v1/athlete/i123/wellness?oldest=2026-12-02&newest=2026-12-02',
    ]);
    expect(urls.join()).not.toContain('clave');
  });

  it('si falla una de las dos lecturas enseña la otra; si fallan las dos, falla', async () => {
    const only = (ok: string) =>
      vi.fn(async (url: string) => (url.includes(ok) ? ({ ok: true, status: 200, json: async () => (ok === 'wellness' ? [{ id: '2026-12-02', steps: 500 }] : [row()]) } as Response) : ({ ok: false, status: 500, json: async () => ({}) } as Response)));
    expect(await fetchStrapDay(creds, '2026-12-02', only('wellness') as unknown as typeof fetch)).toMatchObject({ steps: 500, activities: [] });
    expect((await fetchStrapDay(creds, '2026-12-02', only('activities') as unknown as typeof fetch)).activities).toHaveLength(1);
    await expect(fetchStrapDay(creds, '2026-12-02', reply(500) as unknown as typeof fetch)).rejects.toMatchObject({ problem: 'red' });
    await expect(fetchStrapDay(creds, '2026-12-02', reply(401) as unknown as typeof fetch)).rejects.toMatchObject({ problem: 'clave' });
    await expect(fetchStrapDay(creds, 'hoy', reply(200) as unknown as typeof fetch)).rejects.toBeInstanceOf(IntervalsError);
  });
});
