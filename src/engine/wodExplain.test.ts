import { describe, it, expect } from 'vitest';
import library from '../data/library/pushjerkWods.json';
import { explainWod, notesWithoutOriginal, originalWodTextOf, wodRoundLoads } from './wodExplain';

const SQUATS =
  '5 rounds for max reps:\n3 min:\n• 400 m Row\n• Max Front Squats\n1 min: Rest\nRound 1: 135/85#\nRound 2: 115/75#\nRound 3: 95/65#\nRound 4: 75/55#\nRound 5: 45/35#\nBarbell starts from the ground.';

describe('cómo se hace un WOD real', () => {
  it('intervalos al máximo: rondas, tiempo total, descanso y qué se anota', () => {
    const e = explainWod(SQUATS)!;
    expect(e.headline).toBe('5 rondas · 19 min');
    expect(e.summary).toBe('Cada ronda: 3 min de trabajo y 1 min de descanso. Anotas el total de front squats.');
    expect(e.segments.map((s) => [s.time, s.rest, s.bullets.length])).toEqual([['3 MIN', false, 2], ['1 MIN', true, 0]]);
    expect(e.extras).toEqual(['La barra sale desde el suelo.']);
    expect(e.untranslated).toEqual([]);
  });

  it('peso distinto en cada ronda: la más pesada es tu carga y las demás bajan en proporción, sin bajar de la barra', () => {
    const loads = wodRoundLoads(explainWod(SQUATS)!, [undefined, 40]);
    expect(loads.steps?.entry).toBe(1);
    expect(loads.steps?.loads.map((l) => l.kg)).toEqual([40, 35, 27.5, 22.5, 20]);
  });

  it('tramos de AMRAP con otro peso en cada uno', () => {
    const e = explainWod('2 min AMRAP (0:00-2:00):\n• 4 Deadlifts 135/95#\n1 min Rest (2:00-3:00)\n1 min AMRAP (3:00-4:00):\n• 2 Deadlifts 275/185#')!;
    expect(e.headline).toBe('2 tramos · 4 min');
    expect(wodRoundLoads(e, [100, 100]).byBullet).toEqual([50, 100]);
  });

  it('el mismo peso en toda la lista no cambia nada', () => {
    const e = explainWod('3 rounds for time:\n• 15 Deadlifts 135/95#\n• 15 Burpees')!;
    expect(wodRoundLoads(e, [60, undefined])).toEqual({ byBullet: [null, null], steps: null });
  });

  it('escaleras, AMRAP y por tiempo', () => {
    expect(explainWod('21-15-9 reps for time:\n• Thrusters 95/65#\n• Pull-ups')!.headline).toBe('21-15-9 por tiempo');
    expect(explainWod('15 min AMRAP:\n• 15 Wall Balls 20/14#\n• 15 Burpees')!.headline).toBe('15 min · todas las rondas que puedas');
    expect(explainWod('For time:\n• 50 Burpees')!.summary).toContain('Anotas el tiempo');
  });

  it('una frase que no entiende se queda en inglés; si no entiende la cabecera, no explica nada', () => {
    const e = explainWod('For time:\n• 50 Burpees\nWear a weight vest if you have one. Goal: 5 min.')!;
    expect(e.untranslated).toEqual(['Wear a weight vest if you have one.']);
    expect(explainWod('EMOM until 100 Push-ups:\n• 5 Burpees')).toBeNull();
  });

  it('las notas pierden el original y el aviso de las cargas, pero conservan el consejo', () => {
    const notes = `Ve a ritmo. WOD real de PushJerk (2020-12-29). Las cargas de cada movimiento son las que calcula el coach para ti; las del texto original son Rx de PushJerk en lb. Objetivo 90 reps. Estructura original:\n${SQUATS}`;
    expect(notesWithoutOriginal(notes)).toBe('Ve a ritmo. Objetivo 90 reps.');
    expect(originalWodTextOf(notes)).toBe(SQUATS);
  });

  it('explica la gran mayoría de la biblioteca sin reventar con ninguno', () => {
    const wods = library as unknown as { original: string; lines: unknown[] }[];
    const explained = wods.filter((w) => explainWod(w.original));
    expect(explained.length / wods.length).toBeGreaterThan(0.9);
    for (const w of wods) {
      const e = explainWod(w.original);
      if (e) expect(e.headline.length).toBeGreaterThan(0);
    }
  });
});
