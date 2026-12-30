import { describe, expect, it } from 'vitest';
import { loadTour, nextDiscovery, saveTour, TOUR_STOPS } from './rexTourStops';

const all = () => true;

describe('Rex te enseña la app', () => {
  it('cada descubrimiento sale una sola vez, en su pestaña y uno como mucho al día', () => {
    expect(nextDiscovery({ seen: [], day: null }, 'dashboard', '2027-01-12', all)?.id).toBe('aros');
    expect(nextDiscovery({ seen: ['aros'], day: '2027-01-12' }, 'dashboard', '2027-01-12', all)).toBeNull();
    expect(nextDiscovery({ seen: ['aros'], day: '2027-01-12' }, 'dashboard', '2027-01-13', all)?.id).toBe('fechas');
    expect(nextDiscovery({ seen: [], day: null }, 'nutricion', '2027-01-12', all)?.id).toBe('comido');
    expect(nextDiscovery({ seen: TOUR_STOPS.map((s) => s.id), day: null }, 'dashboard', '2027-01-20', all)).toBeNull();
  });

  it('no enseña lo que no está en pantalla', () => {
    expect(nextDiscovery({ seen: [], day: null }, 'planificacion', '2027-01-12', () => false)).toBeNull();
    expect(nextDiscovery({ seen: [], day: null }, 'dashboard', '2027-01-12', (s) => s.includes('open-year'))?.id).toBe('fechas');
  });

  it('recuerda lo enseñado', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(loadTour(storage)).toEqual({ seen: [], day: null });
    saveTour(storage, { seen: ['aros'], day: '2027-01-12' });
    expect(loadTour(storage)).toEqual({ seen: ['aros'], day: '2027-01-12' });
  });
});
