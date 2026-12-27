import { describe, expect, it } from 'vitest';
import { SEASON_PICKS } from '../data/library/temporada2027Picks';
import { seasonCandidates, seasonWeekday, seasonWodFor } from './seasonPicks';
import { temporadaDay, temporadaMonday } from './temporada2027';
import { getCatalogWod } from './wodCatalog';

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const wodDates = Array.from({ length: 26 }, (_, w) => w + 1)
  .flatMap((n) => [0, 1, 2, 4, 5].map((d) => addDays(temporadaMonday(n), d)))
  .filter((date) => {
    const day = temporadaDay(date);
    return day && !day.rest && !day.isTest;
  });
const picks = Object.entries(SEASON_PICKS).map(([date, id]) => ({ date, wod: getCatalogWod(id)! }));

describe('Temporada 2027: el WOD real de cada día', () => {
  it('cada día con WOD tiene uno fijado, sin repetir ni el WOD ni su combinación de movimientos', () => {
    expect(Object.keys(SEASON_PICKS)).toEqual(wodDates);
    expect(new Set(Object.values(SEASON_PICKS)).size).toBe(wodDates.length);
    expect(new Set(picks.map((p) => [...p.wod.movementIds].sort().join('+'))).size).toBe(picks.length);
    expect(new Set(picks.flatMap((p) => p.wod.movementIds)).size).toBeGreaterThanOrEqual(45);
  });

  it('todos cumplen las reglas de su día y ninguno lleva carrera, GHD ni muscle-up', () => {
    for (const { date, wod } of picks) {
      expect(seasonCandidates(date).map((w) => w.id), `${date} ${wod.id}`).toContain(wod.id);
      expect(wod.movementIds.join(' '), wod.id).not.toMatch(/\brun\b|shuttle|muscle-up|ghd/);
      expect(wod.text, wod.id).not.toMatch(/\brun(ning)?\b|carrera|correr/i);
    }
  });

  it('el viernes nunca lleva peso muerto ni halterofilia con barra antes del oly', () => {
    for (const { date, wod } of picks) {
      if (seasonWeekday(date) === 4) expect(wod.movementIds, `${date} ${wod.id}`).not.toContain('deadlift');
      if (seasonWeekday(date) !== 5) expect(wod.movementIds, `${date} ${wod.id}`).not.toContain('snatch');
    }
  });

  it('con una molestia o con «Otro WOD» sale otro de las mismas reglas que no está puesto en otro día', () => {
    const date = '2027-01-12';
    expect(seasonWodFor(date, () => false)!.wod.id).toBe(SEASON_PICKS[date]);
    const other = seasonWodFor(date, () => false, 1)!;
    expect(other.changed).toBe(true);
    expect(Object.values(SEASON_PICKS)).not.toContain(other.wod.id);
    const sore = seasonWodFor(date, (w) => w.movementIds.includes('wall-ball'))!;
    expect(sore.wod.movementIds).not.toContain('wall-ball');
    expect(seasonCandidates(date).map((w) => w.id)).toContain(sore.wod.id);
    expect(seasonWodFor('2027-01-14', () => false)).toBeNull();
  });
});
