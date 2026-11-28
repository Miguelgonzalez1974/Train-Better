import { describe, expect, it } from 'vitest';
import { makeProfile } from '../../engine/__fixtures';
import { localAthleteRepository } from './localRepository';
import { mergeProfile } from './mergeProfile';
import { stampPrChanges } from './prSync';
import type { AthleteProfile, PrLogEntry } from './types';

const athlete = (snatch: number, over: Partial<AthleteProfile> = {}): AthleteProfile => {
  const p = makeProfile({ onboardedAt: '2026-01-01' });
  return { ...p, prs: { ...p.prs, snatch }, ...over };
};
const log = (...entries: [string, number][]): PrLogEntry[] => entries.map(([date, kg]) => ({ date, key: 'snatch', kg }));
const ms = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
/** Lo que queda tras sincronizar un dispositivo (local) con lo remoto, en los dos sentidos. */
const both = (a: AthleteProfile, b: AthleteProfile) => [mergeProfile(a, b).prs.snatch, mergeProfile(b, a).prs.snatch];

describe('las marcas al sincronizar', () => {
  it('un récord apuntado en un dispositivo no lo borra otro con la marca antigua, sincronice quien sincronice', () => {
    const phone = athlete(65, { prsAt: { snatch: ms('2026-11-27') }, prLog: log(['2026-08-30', 50], ['2026-11-27', 65]) });
    const desktop = athlete(50, { prLog: log(['2026-08-30', 50]) });
    expect(both(phone, desktop)).toEqual([65, 65]);
  });

  it('recupera un récord que ya se había pisado: sin sellos manda el último cambio apuntado', () => {
    const overwritten = athlete(50, { prLog: log(['2026-08-30', 50], ['2026-11-27', 65]) });
    const merged = mergeProfile(overwritten, overwritten);
    expect(merged.prs.snatch).toBe(65);
    expect(merged.prsAt?.snatch).toBeGreaterThan(0);
    expect(merged.variantPrs).toEqual(overwritten.variantPrs);
  });

  it('una corrección a la baja se queda', () => {
    const corrected = athlete(60, { prsAt: { snatch: ms('2026-11-28') }, prLog: log(['2026-11-27', 65], ['2026-11-28', 60]) });
    const stale = athlete(65, { prsAt: { snatch: ms('2026-11-27') }, prLog: log(['2026-11-27', 65]) });
    expect(both(corrected, stale)).toEqual([60, 60]);
  });

  it('un cambio posterior hecho con la versión antigua (sin sello) también gana', () => {
    const stamped = athlete(65, { prsAt: { snatch: ms('2026-11-27') }, prLog: log(['2026-11-27', 65]) });
    const oldApp = athlete(67.5, { prLog: log(['2026-11-29', 67.5]) });
    expect(both(stamped, oldApp)).toEqual([67.5, 67.5]);
  });

  it('si la versión antigua la pisa conservando el sello, desempata el registro', () => {
    const stamp = { snatch: ms('2026-11-27') };
    const records = log(['2026-08-30', 50], ['2026-11-27', 65]);
    expect(both(athlete(65, { prsAt: stamp, prLog: records }), athlete(50, { prsAt: stamp, prLog: records }))).toEqual([65, 65]);
  });

  it('si la versión antigua la pisa en los dos lados con el sello intacto, se recupera del registro', () => {
    const stamp = { snatch: new Date('2026-11-27T00:00:00').getTime() };
    const records = log(['2026-08-30', 50], ['2026-11-27', 65]);
    const stale = athlete(50, { prsAt: stamp, prLog: records });
    expect(both(stale, stale)).toEqual([65, 65]);
    // También con un sello a media mañana de ese mismo día, y con el registro en un solo lado.
    const later = athlete(50, { prsAt: { snatch: ms('2026-11-27') }, prLog: records });
    expect(both(later, athlete(50, { prsAt: { snatch: ms('2026-11-27') } }))).toEqual([65, 65]);
    expect(mergeProfile(stale, stale).prsAt?.snatch).toBe(stamp.snatch);
  });

  it('después de recuperarla, otra copia antigua en los dos lados tampoco la deja mal', () => {
    const records = log(['2026-08-30', 50], ['2026-11-27', 65]);
    // Al recuperar la marca, el dispositivo la sella con la fecha de hoy, posterior a todo el registro.
    const resealed = athlete(50, { prsAt: { snatch: ms('2026-11-29') }, prLog: records });
    expect(both(resealed, resealed)).toEqual([65, 65]);
  });

  it('el repositorio recupera la marca pisada al sincronizar', () => {
    const store = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 };
    const stale = athlete(50, { prsAt: { snatch: new Date('2026-11-27T00:00:00').getTime() }, prLog: log(['2026-08-30', 50], ['2026-11-27', 65]) });
    store.set('train-better:profile', JSON.stringify(stale));
    // Dos vueltas, como al arrancar: fusionar y guardar, y volver a fusionar con lo remoto aún antiguo.
    localAthleteRepository.saveProfile(mergeProfile(stale, localAthleteRepository.getProfile()));
    localAthleteRepository.saveProfile(mergeProfile(stale, localAthleteRepository.getProfile()));
    const saved = localAthleteRepository.getProfile();
    expect(saved.prs.snatch).toBe(65);
    expect(saved.prLog?.filter((e) => e.key === 'snatch').map((e) => e.kg)).toEqual([50, 65]);
  });

  it('un reinicio no se deshace', () => {
    const reset = athlete(0, { prsAt: { snatch: ms('2026-11-29') }, prLog: [] });
    const old = athlete(65, { prsAt: { snatch: ms('2026-11-27') }, prLog: log(['2026-11-27', 65]) });
    expect(both(reset, old)).toEqual([0, 0]);
  });

  it('una marca borrada no resucita', () => {
    const base = athlete(50);
    const removed = { ...base, variantPrs: { powerSnatch: 0 }, prsAt: { powerSnatch: ms('2026-11-28') }, prLog: [{ date: '2026-08-30', key: 'powerSnatch', kg: 60 }] };
    const old = { ...base, variantPrs: { powerSnatch: 60 }, prLog: removed.prLog };
    expect(mergeProfile(old, removed).variantPrs?.powerSnatch).toBe(0);
    expect(mergeProfile(removed, old).variantPrs?.powerSnatch).toBe(0);
  });

  it('sin sellos ni registro sigue ganando el dispositivo que sincroniza, y uno recién instalado cede', () => {
    expect(mergeProfile(athlete(60), athlete(55)).prs.snatch).toBe(55);
    const fresh = { ...athlete(20), onboardedAt: undefined };
    expect(mergeProfile(athlete(60), fresh).prs.snatch).toBe(60);
  });

  it('al guardar solo se sella lo que cambia, y no se vuelve a sellar lo que llega de una fusión', () => {
    const before = athlete(50);
    expect(stampPrChanges(before, athlete(50), 1000)).toBeUndefined();
    expect(stampPrChanges(before, athlete(65), 1000)).toEqual({ snatch: 1000 });
    expect(stampPrChanges(before, athlete(65, { prsAt: { snatch: 500 } }), 1000)).toEqual({ snatch: 500 });
    // Una pantalla con datos viejos que guarda otra marca: cuenta como cambio de ahora.
    expect(stampPrChanges(athlete(65, { prsAt: { snatch: 900 } }), athlete(60, { prsAt: { snatch: 500 } }), 1000)).toEqual({ snatch: 1000 });
  });

  it('el repositorio sella al guardar y la sincronización lo respeta', () => {
    const store = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 };
    localAthleteRepository.saveProfile(athlete(50));
    localAthleteRepository.saveProfile({ ...localAthleteRepository.getProfile(), prs: { ...athlete(65).prs } });
    const saved = localAthleteRepository.getProfile();
    expect(saved.prsAt?.snatch).toBeGreaterThan(0);
    const stale = athlete(50, { prLog: log(['2026-08-30', 50]) });
    localAthleteRepository.saveProfile(mergeProfile(saved, stale));
    expect(localAthleteRepository.getProfile().prs.snatch).toBe(65);
    expect(localAthleteRepository.getProfile().prsAt?.snatch).toBe(saved.prsAt?.snatch);
  });
});
