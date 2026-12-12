import { describe, expect, it } from 'vitest';
import { CLOCK_OTHER_DEFAULT, CLOCK_OTHER_PRESETS } from './ClockWhatPicker';

describe('el reloj de «otra cosa»', () => {
  it('ofrece nombres cortos y uno por defecto que está entre ellos', () => {
    expect(CLOCK_OTHER_PRESETS).toContain(CLOCK_OTHER_DEFAULT);
    for (const name of CLOCK_OTHER_PRESETS) expect(name.length).toBeLessThanOrEqual(24);
  });
});
