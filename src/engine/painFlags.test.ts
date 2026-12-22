import { describe, expect, it } from 'vitest';
import type { PainFlag } from '../data/athlete/types';
import { addPainFlags, getActivePainFlags } from './painFlags';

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
