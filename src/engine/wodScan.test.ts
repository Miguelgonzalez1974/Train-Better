import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../data/athlete/types';
import type { AthleteProfile, SessionBlockResult, SessionHistoryEntry, WodFact } from '../data/athlete/types';
import { allWodFacts, updatedWodArchive, WOD_ARCHIVE_LIMIT, wodFactsOfEntry } from './wodFacts';
import { addDaysIso } from './periodization';
import { buildWodScan, SCAN_TYPES, scanReading, wodScanDetail, type ScanRow } from './wodScan';

const TODAY = '2026-12-05';
const profile = (extra: Partial<AthleteProfile> = {}): AthleteProfile => ({ ...(JSON.parse(JSON.stringify(DEFAULT_PROFILE)) as AthleteProfile), ...extra });
const prs = profile().prs;

const wod = (movementId: string, extra: Partial<SessionBlockResult> = {}): SessionBlockResult => ({ block: 'wod', movementId, ...extra });
const entry = (daysAgo: number, blocks: SessionBlockResult[], extra: Partial<SessionHistoryEntry> = {}): SessionHistoryEntry => ({
  date: addDaysIso(TODAY, -daysAgo),
  mesocycleWeek: 1,
  movementIds: blocks.map((b) => b.movementId),
  rxOrScaled: 'rx',
  rpe: 8,
  durationMin: 60,
  wodBlocks: blocks,
  ...extra,
});
const couplet = (format = 'For Time (5 rondas)') => [wod('thruster', { reps: '10', loadKg: 30, format }), wod('kipping-pull-up', { reps: '10', format })];

describe('la ficha de un WOD', () => {
  it('lo clasifica por modalidad, esquema, duración, repeticiones y carga', () => {
    const [f] = wodFactsOfEntry(entry(1, couplet(), { wodResult: { scoreType: 'time', value: '8:30' } }), prs);
    expect(f.modality).toBe('GW');
    expect(f.scheme).toBe('2');
    expect(f.minutes).toBe(8.5);
    expect(f.reps).toBe(100);
    expect(f.load).toBe('ligero');
    expect(f.value).toBe('8:30');
    expect(f.scaled).toBeUndefined();
  });

  it('cuatro movimientos en una pasada son un chipper; en rondas, no', () => {
    const four = (format: string) => ['wall-ball', 'box-jump', 'toes-to-bar', 'burpee'].map((id) => wod(id, { reps: '30', format }));
    expect(wodFactsOfEntry(entry(1, four('For Time')), prs)[0].scheme).toBe('chipper');
    expect(wodFactsOfEntry(entry(1, four('For Time (3 rondas)')), prs)[0].scheme).toBe('varios');
    expect(wodFactsOfEntry(entry(1, four('AMRAP 15')), prs)[0].scheme).toBe('varios');
  });

  it('compara con lo previsto solo en Rx y marca lo no terminado', () => {
    const base = { kind: 'forTime', unit: 'seconds' as const, mid: 600 };
    const [rx] = wodFactsOfEntry(entry(1, couplet(), { wodResult: { scoreType: 'time', value: '12:00' }, wodTargetBase: base }), prs);
    expect(rx.vsTarget).toBeCloseTo(0.833, 2);
    const [scaled] = wodFactsOfEntry(entry(1, couplet(), { wodResult: { scoreType: 'time', value: '12:00' }, wodTargetBase: base, rxOrScaled: 'scaled' }), prs);
    expect(scaled.vsTarget).toBeUndefined();
    expect(scaled.scaled).toBe(true);
    const [capped] = wodFactsOfEntry(entry(1, couplet(), { wodResult: { scoreType: 'time', value: 'CAP · 3+7', capped: true, capSeconds: 720 } }), prs);
    expect(capped.capped).toBe(true);
    expect(capped.minutes).toBe(12);
  });

  it('no mira los WOD escritos a mano, los no hechos ni la recuperación', () => {
    expect(wodFactsOfEntry(entry(1, couplet(), { freeWod: true }), prs)).toEqual([]);
    expect(wodFactsOfEntry(entry(1, couplet(), { skipped: [{ block: 'wod' }] }), prs)).toEqual([]);
    expect(wodFactsOfEntry(entry(1, couplet('RPE 2-3 suave')), prs)).toEqual([]);
    expect(wodFactsOfEntry({ ...entry(1, []), wodBlocks: undefined }, prs)).toEqual([]);
  });

  it('de los parciales saca el hundimiento y la velocidad por cuartos', () => {
    const split = { date: addDaysIso(TODAY, -1), part: 1 as const, key: 'k', mode: 'ronda' as const, labels: [], segments: [60, 62, 70, 74, 80, 90, 92, 96], totalSeconds: 624, rx: true };
    const [f] = wodFactsOfEntry(entry(1, couplet('For Time (8 rondas)'), { wodSplits: [split] }), prs);
    expect(f.fade).toBeGreaterThan(1.4);
    expect(f.quarters![0]).toBe(1);
    expect(f.quarters![3]).toBeLessThan(0.7);
  });

  it('un doble WOD deja dos fichas', () => {
    const blocks = [wod('thruster', { reps: '10', wodPart: 1 }), wod('row', { reps: '500m', wodPart: 2 })];
    const facts = wodFactsOfEntry(entry(1, blocks, { wodResult: { scoreType: 'time', value: '4:00' }, wodResult2: { scoreType: 'time', value: '2:00' } }), prs);
    expect(facts.map((f) => [f.part, f.modality])).toEqual([[1, 'W'], [2, 'M']]);
  });
});

describe('el archivo de fichas', () => {
  it('conserva lo que ya salió del historial y rehace las fechas que siguen en él', () => {
    const old: WodFact = { date: '2026-01-10', part: 1, movementIds: ['row'], modality: 'M' };
    const stale: WodFact = { date: addDaysIso(TODAY, -1), part: 1, movementIds: ['row'], modality: 'M' };
    const history = [entry(1, couplet())];
    const facts = allWodFacts(profile({ wodArchive: [old, stale] }), history);
    expect(facts.map((f) => f.modality)).toEqual(['M', 'GW']);
  });

  it('no pasa del tope', () => {
    const many = Array.from({ length: WOD_ARCHIVE_LIMIT + 20 }, (_, i): WodFact => ({ date: addDaysIso('2025-01-01', i), part: 1, movementIds: ['row'] }));
    expect(updatedWodArchive(many, [], prs)).toHaveLength(WOD_ARCHIVE_LIMIT);
  });
});

const fact = (daysAgo: number, extra: Partial<WodFact> = {}): WodFact => ({ date: addDaysIso(TODAY, -daysAgo), part: 1, movementIds: ['thruster', 'kipping-pull-up'], modality: 'GW', scheme: '2', minutes: 8, ...extra });

describe('cuánto vas en Rx', () => {
  const weight = (daysAgo: number, loadKg: number) => fact(daysAgo, { scaled: true, scales: [{ movementId: 'thruster', kind: 'peso', loadKg, rxKg: 43 }] });
  const swap = (daysAgo: number) => fact(daysAgo, { scaled: true, scales: [{ movementId: 'kipping-pull-up', kind: 'movimiento', substituteId: 'ring-row' }] });

  it('reparte los WOD entre Rx, peso, movimiento, las dos cosas y sin decir qué', () => {
    const both = fact(4, { scaled: true, scales: [{ movementId: 'thruster', kind: 'peso', loadKg: 30, rxKg: 43 }, { movementId: 'kipping-pull-up', kind: 'movimiento' }] });
    const { rx } = buildWodScan([fact(1), fact(2), fact(3), both, weight(5, 35), swap(6), fact(7, { scaled: true }), fact(8, { scoreType: 'time', capped: true })], TODAY, '3m');
    expect(rx).toMatchObject({ total: 8, rx: 4, pct: 50, split: { weight: 1, movement: 1, both: 1, unknown: 1 }, unfinished: { n: 1, of: 1 }, delta: null });
  });

  it('en el peso dice cuánto falta ahora y cuánto faltaba antes', () => {
    const { rx } = buildWodScan([weight(20, 31), weight(5, 35)], TODAY, '3m');
    expect(rx.weights).toEqual([expect.objectContaining({ id: 'thruster', times: 2, usedKg: 35, rxKg: 43, gapBefore: 12, lastAsWritten: false })]);
    expect(buildWodScan([weight(20, 31), fact(5)], TODAY, '3m').rx.weights[0]).toMatchObject({ gapBefore: null, lastAsWritten: true });
  });

  it('en un movimiento cuenta las veces que salió como estaba, sin los escalados sin detalle', () => {
    const { rx } = buildWodScan([swap(9), fact(6), swap(4), fact(2, { scaled: true })], TODAY, '3m');
    expect(rx.moves[0]).toMatchObject({ id: 'kipping-pull-up', times: 2, asWritten: 1, appearances: 3, recent: [false, true, false] });
    expect(rx.moves[0].substitute).toBeTruthy();
  });

  it('compara con el periodo anterior cuando hay con qué', () => {
    const earlier = [40, 45, 50].map((d) => fact(d, { scaled: true }));
    expect(buildWodScan([...earlier, fact(3), fact(5)], TODAY, '4s').rx.delta).toBe(100);
  });
});

describe('el informe de WOD', () => {
  const chippers = [2, 9, 16].map((d) => fact(d, { scheme: 'chipper', modality: 'G', minutes: 18, scoreType: 'time', value: 'CAP', capped: true }));
  const couplets = [3, 10, 17].map((d) => fact(d, { scoreType: 'time', value: '7:00', num: 420, vsTarget: 1.12 }));

  it('dice dónde bajas y dónde rindes, con tres WOD que se puedan juzgar', () => {
    const scan = buildWodScan([...chippers, ...couplets], TODAY, '3m');
    expect(scan.total).toBe(6);
    expect(scan.rows.scheme.map((r) => [r.id, r.verdict, r.share])).toEqual([['2', 'bien', 50], ['chipper', 'bajas', 50]]);
    expect(scan.weakest?.type).toBeDefined();
    expect(scan.weakest?.title).toContain('no llegas al final');
  });

  it('los porcentajes de cada barra son sobre los WOD que se pueden clasificar así', () => {
    const scan = buildWodScan([fact(1, { reps: 40 }), fact(2, { reps: 200 }), fact(3)], TODAY, '3m');
    expect(scan.rows.reps.map((r) => [r.short, r.share])).toEqual([['Pocas <60', 50], ['Muchas 150+', 50]]);
    expect(scan.unknown.reps).toBe(1);
  });

  it('con menos de tres dice cuántos faltan; sin datos para juzgar no inventa', () => {
    const scan = buildWodScan([fact(1, { capped: true }), fact(2), fact(3)], TODAY, '3m');
    expect(scan.rows.scheme[0]).toMatchObject({ verdict: 'faltan', judged: 1, missing: 2, count: 3 });
    expect(scan.weakest).toBeNull();
  });

  it('el periodo recorta, y cuenta repetidos y marcas', () => {
    const facts = [fact(60, { key: 'bm:fran', reference: true, scoreType: 'time', num: 400 }), fact(5, { key: 'bm:fran', reference: true, scoreType: 'time', num: 360 })];
    expect(buildWodScan(facts, TODAY, '4s')).toMatchObject({ total: 1, reference: 1, repeated: 1, records: 1 });
    expect(buildWodScan(facts, TODAY, '3m').total).toBe(2);
  });

  it('el detalle de un tipo da las cifras, lo que frena y un consejo', () => {
    const facts = [1, 8, 15].map((d) => fact(d, { scheme: 'chipper', scaled: true, scales: [{ movementId: 'toes-to-bar', kind: 'movimiento' }], movementIds: ['toes-to-bar', 'row'], feel: 'duro', fade: 1.3, quarters: [1, 0.95, 0.85, 0.7], value: '15:00' }));
    const detail = wodScanDetail(facts, TODAY, '3m', 'scheme', 'chipper')!;
    expect(detail.verdict).toBe('bajas');
    expect(detail.signals.scaled).toEqual({ n: 3, of: 3 });
    expect(detail.quarters).toEqual({ speed: [1, 0.95, 0.85, 0.7], of: 3 });
    expect(detail.brake).toMatchObject({ why: 'escala', n: 3, of: 3 });
    expect(detail.advice).toContain('Sal más tranquilo');
    expect(detail.recent).toHaveLength(3);
    expect(wodScanDetail(facts, TODAY, '3m', 'scheme', '1')).toBeNull();
  });

  it('si rindes bien pero te hundes, el consejo no dice que todo va bien', () => {
    const facts = [1, 8, 15].map((d) => fact(d, { vsTarget: 1.2, fade: 1.4 }));
    const detail = wodScanDetail(facts, TODAY, '3m', 'scheme', '2')!;
    expect(detail.verdict).toBe('bien');
    expect(detail.advice).toContain('acabas mucho más lento');
  });
});

describe('la frase de cada clasificación', () => {
  const row = (id: string, verdict: ScanRow['verdict'], count: number): ScanRow => ({ id, label: id, short: id, count, share: 10, verdict, judged: count, missing: 0 });

  it('dice dónde flojeas primero y, si no, dónde vas bien', () => {
    expect(scanReading([row('a', 'bien', 5), row('b', 'bajas', 2)])).toEqual({ tone: 'bad', text: 'Flojeas: b' });
    expect(scanReading([row('a', 'bien', 5), row('c', 'bien', 7), row('d', 'objetivo', 9)])).toEqual({ tone: 'good', text: 'Bien: c' });
  });

  it('calla si ninguno destaca', () => {
    expect(scanReading([row('a', 'objetivo', 5), row('b', 'faltan', 2)])).toBeNull();
    expect(scanReading([])).toBeNull();
  });

  it('cada clasificación tiene sus tipos para dibujarlos aunque no los hayas hecho', () => {
    expect(SCAN_TYPES.duration.map((t) => t.id)).toEqual(['sprint', 'corto', 'medio', 'largo']);
    expect(SCAN_TYPES.load.map((t) => t.id)).toEqual(['sin', 'ligero', 'pesado']);
  });
});
