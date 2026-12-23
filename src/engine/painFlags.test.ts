import { describe, expect, it } from 'vitest';
import type { PainFlag } from '../data/athlete/types';
import { addPainFlags, applyPainFollowUps, getActivePainFlags } from './painFlags';

const TODAY = '2026-12-22';
let n = 0;
const id = () => `n${++n}`;

describe('las molestias nuevas del check-in', () => {
  it('cada una pasa a ser un aviso con su zona y su fecha de caducidad', () => {
    const { painFlags, added } = addPainFlags([], [{ area: 'hombro', duration: 'dias' }, { area: 'rodilla', duration: 'indefinido' }], TODAY, id);
    expect(painFlags).toHaveLength(2);
    expect(added.map((f) => [f.area, f.createdDate, f.until])).toEqual([
      ['hombro', TODAY, '2026-12-27'],
      ['rodilla', TODAY, null],
    ]);
  });

  it('si la zona ya tenía un aviso activo, el nuevo lo sustituye; los avisos viejos de otras zonas se quedan', () => {
    const old: PainFlag[] = [
      { id: 'a', area: 'rodilla', createdDate: '2026-12-10', until: null },
      { id: 'b', area: 'hombro', createdDate: '2026-12-20', until: '2026-12-30' },
    ];
    const { painFlags } = addPainFlags(old, [{ area: 'rodilla', duration: 'semanas' }], TODAY, id);
    expect(painFlags.map((f) => f.id).includes('a')).toBe(false);
    expect(getActivePainFlags(painFlags, TODAY).map((f) => f.area).sort()).toEqual(['hombro', 'rodilla']);
  });

  it('sin molestias nuevas no cambia nada', () => {
    const old: PainFlag[] = [{ id: 'a', area: 'rodilla', createdDate: '2026-12-10', until: null }];
    expect(addPainFlags(old, [], TODAY, id)).toEqual({ painFlags: old, added: [] });
  });
});

describe('una zona, un solo aviso', () => {
  // Así quedaban los datos al marcar dos veces la misma zona desde «Me duele algo».
  const twice: PainFlag[] = [
    { id: 'a', area: 'rodilla', createdDate: '2026-12-18', until: '2026-12-30' },
    { id: 'b', area: 'rodilla', createdDate: '2026-12-20', until: '2026-12-25' },
    { id: 'c', area: 'hombro', createdDate: '2026-12-20', until: null },
  ];

  it('aunque haya dos guardados, solo se enseña uno: el que más dura', () => {
    expect(getActivePainFlags(twice, TODAY).map((f) => f.id)).toEqual(['a', 'c']);
    const forever: PainFlag[] = [...twice, { id: 'd', area: 'rodilla', createdDate: '2026-12-19', until: null }];
    expect(getActivePainFlags(forever, TODAY).map((f) => f.id)).toEqual(['c', 'd']);
  });

  it('lo que contestas de la zona vale para todos sus avisos: «Ya pasó» no deja reaparecer el otro', () => {
    const cleared = applyPainFollowUps(twice, { a: 'paso' }, TODAY);
    expect(getActivePainFlags(cleared, TODAY).map((f) => f.area)).toEqual(['hombro']);
    const better = applyPainFollowUps(twice, { a: 'mejor' }, TODAY);
    expect(better.filter((f) => f.area === 'rodilla').every((f) => f.until! <= '2026-12-25')).toBe(true);
    expect(better.find((f) => f.id === 'c')).toEqual(twice[2]);
  });
});

