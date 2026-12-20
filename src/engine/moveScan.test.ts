import { describe, expect, it } from 'vitest';
import type { WodFact } from '../data/athlete/types';
import { buildMoveScan, moveScanDetail } from './moveScan';
import { addDaysIso } from './periodization';

const TODAY = '2026-12-05';
const ago = (days: number) => addDaysIso(TODAY, -days);
const wod = (daysAgo: number, movementIds: string[], extra: Partial<WodFact> = {}): WodFact => ({ date: ago(daysAgo), part: 1, movementIds, ...extra });
const lighter = (loadKg: number) => ({ scaled: true, scales: [{ movementId: 'thruster', kind: 'peso' as const, loadKg, rxKg: 43 }] });

describe('el informe de movimientos', () => {
  const facts = [
    wod(40, ['thruster', 'kipping-pull-up'], lighter(31)),
    wod(30, ['thruster', 'kipping-pull-up'], lighter(35)),
    wod(20, ['thruster', 'kipping-pull-up']),
    wod(10, ['thruster', 'kipping-pull-up'], lighter(37)),
    wod(5, ['kipping-pull-up', 'toes-to-bar'], { scaled: true, scales: [{ movementId: 'toes-to-bar', kind: 'movimiento', substituteId: 'knees-to-elbow' }] }),
  ];

  it('frena el movimiento que se escala a menudo y va bien el que sale como está escrito', () => {
    const scan = buildMoveScan(facts, TODAY, '3m');
    expect(scan).toMatchObject({ wods: 5, movements: 3 });
    expect(scan.top).toMatchObject({ id: 'thruster', verdict: 'frena', reason: 'bajas el peso en 3 de 4', scaled: { n: 3, of: 4 } });
    const rows = scan.bars.flatMap((b) => b.items);
    expect(rows.find((r) => r.id === 'kipping-pull-up')).toMatchObject({ verdict: 'bien', reason: 'sale como está escrito' });
    expect(rows.find((r) => r.id === 'toes-to-bar')).toMatchObject({ verdict: 'faltan', missing: 2 });
  });

  it('un WOD escalado sin decir qué no cuenta para ningún movimiento', () => {
    const scan = buildMoveScan([wod(1, ['kipping-pull-up'], { scaled: true }), wod(2, ['kipping-pull-up']), wod(3, ['kipping-pull-up'])], TODAY, '3m');
    expect(scan.bars[0].items[0]).toMatchObject({ times: 3, scaled: { n: 0, of: 2 }, verdict: 'faltan' });
  });

  it('lo que más cede en los parciales frena aunque no se escale', () => {
    const paced = (d: number) => wod(d, ['kipping-pull-up', 'thruster'], { fade: 1.3, weak: 'Thruster' });
    const scan = buildMoveScan([paced(1), paced(8)], TODAY, '3m');
    expect(scan.top).toMatchObject({ id: 'thruster', verdict: 'frena', reason: 'es lo que más cede en 2 de 2 con parciales' });
  });

  it('si solo van peor los WOD donde sale, queda a vigilar y se dice como coincidencia', () => {
    const bad = (d: number) => wod(d, ['toes-to-bar'], { vsTarget: 0.8 });
    const good = (d: number) => wod(d, ['kipping-pull-up'], { vsTarget: 1.1 });
    const scan = buildMoveScan([bad(1), bad(2), bad(3), good(4), good(5), good(6)], TODAY, '3m');
    expect(scan.attention.map((r) => [r.id, r.verdict])).toEqual([['toes-to-bar', 'vigilar']]);
    expect(scan.attention[0].reason).toBe('los WOD donde sale te van peor (3 de 3)');
    expect(scan.top).toBeNull();
  });

  it('cuando todos los WOD van mal, ningún movimiento carga con la culpa', () => {
    const bad = (d: number, id: string) => wod(d, [id], { vsTarget: 0.8 });
    const scan = buildMoveScan([bad(1, 'kipping-pull-up'), bad(2, 'kipping-pull-up'), bad(3, 'kipping-pull-up'), bad(4, 'toes-to-bar'), bad(5, 'toes-to-bar'), bad(6, 'toes-to-bar')], TODAY, '3m');
    expect(scan.attention).toEqual([]);
  });

  it('con muchos movimientos junta el resto sin esconder el que frena', () => {
    const many = ['kipping-pull-up', 'toes-to-bar', 'burpee', 'push-up', 'knees-to-elbow', 'handstand-push-up', 'ring-dip', 'chest-to-bar-pull-up'];
    const list = many.flatMap((id, i) => Array.from({ length: 10 - i }, (_, n) => wod(n + 1, [id])));
    const rare = [1, 2, 3].map((d) => wod(d, ['rope-climb'], { scaled: true, scales: [{ movementId: 'rope-climb', kind: 'movimiento' as const }] }));
    const bar = buildMoveScan([...list, ...rare], TODAY, '3m').bars.find((b) => b.domain === 'gymnastics')!;
    expect(bar.items.map((r) => r.id)).toContain('rope-climb');
    expect(bar.items.length).toBe(5);
    expect(bar.others?.count).toBe(many.length + 1 - 5);
  });

  it('avisa de lo que hace tiempo que no sale', () => {
    const scan = buildMoveScan([wod(70, ['rope-climb']), wod(50, ['rope-climb']), wod(2, ['kipping-pull-up']), wod(3, ['kipping-pull-up'])], TODAY, '4s');
    expect(scan.stale).toEqual([{ id: 'rope-climb', name: expect.any(String), days: 50 }]);
  });

  it('cada fila trae sus últimas veces y los kilos de la última vez que bajaste el peso', () => {
    const scan = buildMoveScan([wod(40, ['thruster', 'row'], lighter(31)), wod(30, ['thruster', 'row'], lighter(35)), wod(20, ['thruster', 'row']), wod(10, ['thruster', 'row'], lighter(37))], TODAY, '3m');
    const thruster = scan.bars.flatMap((b) => b.items).find((r) => r.id === 'thruster')!;
    expect(thruster.marks).toEqual([false, false, true, false]);
    expect(thruster.load).toEqual({ usedKg: 37, rxKg: 43 });
    const row = scan.bars.flatMap((b) => b.items).find((r) => r.id === 'row')!;
    expect(row.marks).toEqual([true, true, true, true]);
    expect(row.load).toBeNull();
  });

  it('en el detalle dice los kilos, las últimas veces y qué haría', () => {
    const d = moveScanDetail(facts, TODAY, '3m', 'thruster')!;
    expect(d.load).toEqual({ usedKg: 37, rxKg: 43, firstKg: 31 });
    expect(d.marks).toEqual([false, false, true, false]);
    expect(d.advice).toContain('39,5 kg');
    expect(d.recent[0]).toMatchObject({ tag: 'con 37 kg', tone: 'warn' });
    expect(moveScanDetail(facts, TODAY, '3m', 'toes-to-bar')!.substitute).toBeTruthy();
    expect(moveScanDetail(facts, TODAY, '3m', 'rope-climb')).toBeNull();
  });
});
