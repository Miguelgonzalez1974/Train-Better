import { describe, expect, it } from 'vitest';
import type { DailySession, SessionBlockResult } from '../../data/athlete/types';
import { blockDoneMap, skippedBlocks } from './DaySessionBlocks';

const b = (block: SessionBlockResult['block'], extra: Partial<SessionBlockResult> = {}): SessionBlockResult => ({ block, movementId: 'x', ...extra });
const session = (blocks: SessionBlockResult[]) => ({ date: '2026-12-09', blocks }) as unknown as DailySession;

describe('bloques hechos en una sesión cerrada', () => {
  const s = session([b('warmup'), b('strength'), b('wod'), b('accessory'), b('cooldown')]);

  it('cerrada, todo cuenta como hecho', () => {
    expect(blockDoneMap(s, { completed: true })).toEqual({ warmup: true, strength: true, wod: true, accessory: true, cooldown: true });
  });

  it('lo que se marcó como «No» al cerrar no cuenta como hecho', () => {
    const done = blockDoneMap(s, { completed: true, skipped: [{ block: 'accessory', reason: 'tiempo' }] });
    expect(done.accessory).toBe(false);
    expect(done.strength).toBe(true);
    expect(done.wod).toBe(true);
  });

  it('un WOD solo es «no hecho» si se saltaron todas sus partes', () => {
    const doble = session([b('wod', { wodPart: 1 }), b('wod', { wodPart: 2 })]);
    expect(skippedBlocks(doble, [{ block: 'wod', part: 2 }]).has('wod')).toBe(false);
    expect(skippedBlocks(doble, [{ block: 'wod', part: 1 }, { block: 'wod', part: 2 }]).has('wod')).toBe(true);
    expect(skippedBlocks(s, [{ block: 'wod', part: 1 }]).has('wod')).toBe(true);
  });

  it('sin nada saltado no cambia nada', () => {
    expect(skippedBlocks(s, undefined).size).toBe(0);
    expect(skippedBlocks(s, []).size).toBe(0);
  });
});

describe('un accesorio con todas las series desmarcadas', () => {
  it('no cuenta como hecho aunque no se pulsara «No he hecho ninguno»', () => {
    const s = session([b('strength'), b('accessory', { loggedSets: 0 }), b('accessory', { loggedSets: 0 })]);
    expect(skippedBlocks(s, undefined).has('accessory')).toBe(true);
    expect(blockDoneMap(s, { completed: true }).accessory).toBe(false);
  });

  it('con alguna serie hecha, o sin anotar nada, sigue contando como hecho', () => {
    expect(blockDoneMap(session([b('accessory', { loggedSets: 0 }), b('accessory', { loggedSets: 2 })]), { completed: true }).accessory).toBe(true);
    expect(blockDoneMap(session([b('accessory')]), { completed: true }).accessory).toBe(true);
  });
});
