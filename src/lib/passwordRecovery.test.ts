import { describe, expect, it, vi } from 'vitest';
import { createRecoveryFlag } from './passwordRecovery';

describe('llegada desde el correo de la contraseña', () => {
  it('recuerda que está pendiente aunque nadie escuchara todavía, y avisa al apagarse', () => {
    const flag = createRecoveryFlag();
    flag.start();
    expect(flag.pending()).toBe(true);
    const seen = vi.fn();
    const off = flag.subscribe(seen);
    flag.start();
    expect(seen).not.toHaveBeenCalled();
    flag.done();
    expect(flag.pending()).toBe(false);
    expect(seen).toHaveBeenCalledTimes(1);
    off();
    flag.start();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
