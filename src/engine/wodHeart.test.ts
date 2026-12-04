import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { addSample, coverageOf, dayHeart, dayHeartSummary, dominantZone, duringCurve, heartClock, heartPoints, heartReference, maxHrByAge, mergeHeartLog, summarizeWod, zoneOf, zoneRanges } from './wodHeart';

const REF = { rest: 49, maxRef: 172 };
const run = (samples: number[]) => ({ date: '2026-12-07', startedAt: 1000, samples });
const record = (over: Partial<WodHeartRecord> = {}): WodHeartRecord => ({
  date: '2026-12-07',
  startedAt: 1000,
  updatedAt: 1000,
  durationSec: 840,
  coveredSec: 840,
  avg: 148,
  max: 168,
  sustainedMax: 166,
  zones: [40, 70, 200, 390, 140],
  maxRef: 172,
  rest: 49,
  ...over,
});

describe('referencias de pulso', () => {
  it('estima el máximo por la edad y lo sube con lo que ya hayas mantenido', () => {
    expect(maxHrByAge(1974, '2026-12-07')).toBe(172);
    expect(maxHrByAge(undefined, '2026-12-07')).toBeNull();
    expect(heartReference({ birthYear: 1974 }, '2026-12-07')).toEqual({ maxRef: 172, rest: 60 });
    expect(heartReference({ birthYear: 1974, wodHeartLog: [record({ sustainedMax: 177 })] }, '2026-12-07').maxRef).toBe(177);
  });

  it('el reposo es el de esa mañana o la mediana de las dos últimas semanas', () => {
    const readinessLog = [
      { date: '2026-11-01', restingHr: 70 },
      { date: '2026-12-04', restingHr: 48 },
      { date: '2026-12-05', restingHr: 52 },
      { date: '2026-12-06', restingHr: 50 },
    ] as never;
    expect(heartReference({ readinessLog }, '2026-12-07').rest).toBe(50);
    expect(heartReference({ readinessLog, hrvHistory: [{ date: '2026-12-07', hrv: 44, restingHr: 49 }] }, '2026-12-07').rest).toBe(49);
  });

  it('reparte las zonas por el recorrido entre reposo y máximo', () => {
    expect([100, 123, 137, 148, 160].map((bpm) => zoneOf(bpm, REF))).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('nombre, hora y borrado', () => {
  it('los borrados no cuentan ni para el día ni para el máximo de referencia', () => {
    const log = [record(), record({ startedAt: 2000, deleted: true, sustainedMax: 190 })];
    expect(dayHeart(log, '2026-12-07')).toHaveLength(1);
    expect(heartReference({ birthYear: 1974, wodHeartLog: log }, '2026-12-07').maxRef).toBe(172);
  });

  it('la hora solo sale si es real, y el nombre viaja en el resumen', () => {
    expect(heartClock(1)).toBeNull();
    const at = new Date(2026, 11, 7, 18, 5).getTime();
    expect(heartClock(at)).toBe('18:05');
    expect(summarizeWod({ ...run(Array(100).fill(130)), label: 'Fran' }, 100, REF, 1)?.label).toBe('Fran');
    expect(summarizeWod(run(Array(100).fill(130)), 100, REF, 1)).not.toHaveProperty('label');
  });
});

describe('las zonas', () => {
  it('dan las pulsaciones de cada una, las mismas con las que se cuentan', () => {
    const ref = { rest: 49, maxRef: 178 };
    expect(zoneRanges(ref)).toEqual([
      { from: null, to: 126 },
      { from: 127, to: 139 },
      { from: 140, to: 152 },
      { from: 153, to: 165 },
      { from: 166, to: null },
    ]);
    for (const [rest, maxRef] of [[49, 178], [49, 172], [50, 175], [60, 180]]) {
      zoneRanges({ rest, maxRef }).forEach(({ from, to }, i) => {
        if (from !== null) expect([zoneOf(from - 1, { rest, maxRef }), zoneOf(from, { rest, maxRef })]).toEqual([i, i + 1]);
        if (to !== null) expect(zoneOf(to, { rest, maxRef })).toBe(i + 1);
      });
    }
  });

  it('dice en cuál se ha estado más', () => {
    expect(dominantZone({ zones: [130, 50, 175, 584, 90] })).toBe(3);
    expect(dominantZone({ zones: [0, 0, 60, 60, 0] })).toBe(3);
  });
});

describe('resumen del WOD', () => {
  it('rellena los huecos cortos y deja los largos', () => {
    const samples: number[] = [];
    addSample(samples, 0, 120);
    addSample(samples, 3, 130);
    expect(samples).toEqual([120, 120, 120, 130]);
    addSample(samples, 12, 140);
    expect(samples.slice(4, 12)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(samples[12]).toBe(140);
    addSample(samples, 12, 141);
    expect(samples).toHaveLength(13);
  });

  it('saca media, máximo, máximo mantenido y zonas', () => {
    const samples = [...Array(60).fill(120), ...Array(55).fill(160), ...Array(5).fill(190)];
    const r = summarizeWod(run(samples), 120, REF, 5000)!;
    expect(r).toMatchObject({ durationSec: 120, coveredSec: 120, avg: 141, max: 190, sustainedMax: 160, maxRef: 172, rest: 49 });
    expect(r.zones.reduce((a, b) => a + b, 0)).toBe(120);
    expect(coverageOf(r)).toBe(1);
  });

  it('no guarda un arranque corto ni un WOD sin lecturas', () => {
    expect(summarizeWod(run(Array(40).fill(130)), 40, REF, 1)).toBeNull();
    expect(summarizeWod(run([]), 600, REF, 1)).toBeNull();
  });

  it('con señal en menos del 80 % no calcula la energía', () => {
    expect(heartPoints(record())).toBe(7);
    expect(heartPoints(record({ coveredSec: 600 }))).toBeNull();
  });

  it('suma los WOD del día y calla el gasto si en alguno faltó señal', () => {
    expect(dayHeartSummary([])).toBeNull();
    expect(dayHeartSummary([record(), record({ startedAt: 2000 })])).toEqual({ minutes: 28, points: 14 });
    expect(dayHeartSummary([record(), record({ startedAt: 2000, coveredSec: 100 })])).toEqual({ minutes: 28, points: null });
  });

  it('al fundir dos copias no borra nada y gana la versión más reciente', () => {
    const merged = mergeHeartLog([record({ updatedAt: 2000, recovery: 27 })], [record(), record({ date: '2026-12-08', startedAt: 3000 })]);
    expect(merged.map((r) => [r.date, r.recovery])).toEqual([
      ['2026-12-07', 27],
      ['2026-12-08', undefined],
    ]);
    expect(mergeHeartLog(undefined, undefined)).toEqual([]);
  });
});

describe('el pulso durante el WOD', () => {
  it('queda una cifra por cada 5 s: la media de lo leído, 0 si no llegó nada, y como mucho una hora', () => {
    expect(duringCurve([100, 102, 104, 106, 108, 0, 0, 0, 0, 0, 150, 0, 160], 13)).toEqual([104, 0, 155]);
    expect(duringCurve([100, 100, 100, 100, 100, 200], 5)).toEqual([100]);
    expect(duringCurve(Array(5000).fill(120), 5000)).toHaveLength(720);
  });

  it('el resumen del WOD la lleva', () => {
    const r = summarizeWod({ date: '2026-12-07', startedAt: 1, samples: Array(100).fill(130) }, 100, { maxRef: 172, rest: 49 }, 1)!;
    expect(r.during).toEqual(Array(20).fill(130));
  });
});
