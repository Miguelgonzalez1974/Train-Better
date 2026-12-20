import { describe, expect, it } from 'vitest';
import type { AthleteProfile, WodFact } from '../data/athlete/types';
import type { LevelSnapshot } from './levelCategories';
import type { LiftScan } from './liftScan';
import { addDaysIso } from './periodization';
import type { RecoveryScan } from './recoveryScan';
import { byUrgency, levelHeader, liftHeader, recoveryHeader, scanHeaders } from './scanHeaders';

const TODAY = '2026-12-05';
const wod = (daysAgo: number, extra: Partial<WodFact> = {}): WodFact => ({ date: addDaysIso(TODAY, -daysAgo), part: 1, movementIds: ['thruster', 'kipping-pull-up'], ...extra });
const lighter = (loadKg: number) => ({ scaled: true, scales: [{ movementId: 'thruster', kind: 'peso' as const, loadKg, rxKg: 43 }] });
const profileWith = (archive: WodFact[]) => ({ goals: [], prs: {}, painFlags: [], wodArchive: archive }) as unknown as AthleteProfile;

describe('las cabeceras de los informes del Escáner', () => {
  it('siempre salen las cinco y sin datos ninguna tiene color', () => {
    const headers = scanHeaders(profileWith([]), [], TODAY);
    expect(headers.map((h) => h.id).sort()).toEqual(['fuerza', 'movimientos', 'nivel', 'recuperacion', 'wod']);
    expect(headers.every((h) => h.tone === 'none')).toBe(true);
  });

  it('un movimiento que frena va el primero, en rojo, con la misma frase de la minitarjeta', () => {
    const archive = [wod(40, lighter(31)), wod(30, lighter(35)), wod(20), wod(10, lighter(37))];
    const headers = scanHeaders(profileWith(archive), [], TODAY);
    expect(headers[0]).toMatchObject({ id: 'movimientos', tone: 'bad', verdict: 'Te frena: Thruster · bajas el peso en 3 de 4' });
    expect(headers[0].figures.map((f) => f.label)).toEqual(['WOD', 'te frenan', 'a vigilar']);
    expect(headers[0].figures[1]).toMatchObject({ value: '1', tone: 'bad' });
    expect(headers[0].drawing?.kind).toBe('bars');
  });

  it('un fallo al calcular no rompe nada', () => {
    const headers = scanHeaders({} as AthleteProfile, [], TODAY);
    expect(headers).toHaveLength(5);
    expect(headers.every((h) => h.tone === 'none')).toBe(true);
  });

  it('el orden va de lo más urgente a lo menos, y lo que no se puede juzgar, al final', () => {
    const h = (id: 'wod' | 'nivel' | 'fuerza' | 'recuperacion', tone: 'bad' | 'warn' | 'good' | 'info' | 'none') => ({ id, tone, verdict: '', figures: [], drawing: null });
    expect(byUrgency([h('wod', 'none'), h('nivel', 'good'), h('fuerza', 'bad'), h('recuperacion', 'info')]).map((x) => x.id)).toEqual(['fuerza', 'recuperacion', 'nivel', 'wod']);
  });

  it('fuerza: una barra parada se dice y su curva es la que se dibuja', () => {
    const scan = {
      sessions: 31,
      sets: 200,
      records: 4,
      tests: 1,
      quality: { pct: 63 },
      stalled: { key: 'benchPress', title: 'Press banca: 9 semanas sin subir' },
      lifts: [
        { key: 'backSquat', verdict: 'sube', spark: [100, 110, 120] },
        { key: 'benchPress', verdict: 'parado', spark: [90, 92, 91] },
      ],
    } as unknown as LiftScan;
    expect(liftHeader(scan)).toMatchObject({ tone: 'warn', verdict: 'Press banca: 9 semanas sin subir', drawing: { kind: 'line', values: [90, 92, 91], tone: 'warn' } });
    expect(liftHeader(scan).figures.map((f) => f.value)).toEqual(['31', '63 %', '4']);
  });

  it('recuperación: el índice pone el color y la comparación va en la frase', () => {
    const scan = { checkins: 22, shortNights: 5, index: { value: 72, zone: 'media', n: 22, previous: 76, delta: -4 }, buckets: [{ key: 'a', label: 'a', value: 72, zone: 'media' }] } as unknown as RecoveryScan;
    expect(recoveryHeader(scan)).toMatchObject({ tone: 'info', verdict: 'Llegas normal: 4 puntos menos que el periodo anterior' });
    expect(recoveryHeader({ ...scan, index: null, buckets: [] } as unknown as RecoveryScan)).toMatchObject({ tone: 'none', drawing: null });
  });

  it('nivel: con menos de tres categorías no hay número y se dice cuántas hay', () => {
    const categories = Array.from({ length: 8 }, (_, i) => ({ key: String(i), score: i < 2 ? 50 : null }));
    expect(levelHeader({ categories, overall: null, delta: null, filled: 2 } as unknown as LevelSnapshot)).toMatchObject({ tone: 'none', verdict: 'Aún sin número: 2 de 8 categorías con datos (hacen falta 3)' });
    expect(levelHeader({ categories, overall: 64, delta: 3, filled: 7 } as unknown as LevelSnapshot)).toMatchObject({ tone: 'info', verdict: 'Subes: +3 en 3 meses' });
  });
});
