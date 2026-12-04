import { describe, expect, it, vi } from 'vitest';
import type { AthleteProfile, WodHeartRecord } from '../data/athlete/types';
import { hasCurve, isFullCurve, lastSlot } from '../engine/heartRecovery';
import { mergeHeartLog } from '../engine/wodHeart';
import { createWodHeartRecorder } from './wodHeartRecorder';
import type { HrSnapshot } from './heartRateMonitor';

vi.mock('../data/athlete/athleteRepository', () => ({ athleteRepository: {} }));

function setup() {
  let time = 0;
  let listener = () => {};
  let snapshot = { status: 'idle', bpm: null, session: { lastAt: null } } as unknown as HrSnapshot;
  let profile = { birthYear: 1974 } as AthleteProfile;
  const saved: WodHeartRecord[] = [];
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  const env = {
    monitor: { subscribe: (fn: () => void) => ((listener = fn), () => {}), snapshot: () => snapshot },
    now: () => time,
    today: () => '2026-12-07',
    profile: () => profile,
    save: (r: WodHeartRecord) => {
      saved.push(r);
      profile = { ...profile, wodHeartLog: mergeHeartLog(profile.wodHeartLog, [r]) };
    },
    storage,
  };
  const recorder = createWodHeartRecorder(env);
  /** Pasan `seconds` segundos con una lectura por segundo. */
  const beat = (seconds: number, bpm: number, status = 'connected') => {
    for (let i = 0; i < seconds; i++) {
      time += 1000;
      snapshot = { status, bpm, session: { lastAt: time } } as unknown as HrSnapshot;
      listener();
    }
  };
  return { recorder, env, beat, saved, data, wait: (seconds: number) => (time += seconds * 1000), log: () => profile.wodHeartLog ?? [] };
}

describe('grabación del pulso del WOD', () => {
  it('guarda al parar y mide cuánto baja en el minuto siguiente', () => {
    const { recorder, beat, log, data } = setup();
    beat(30, 90);
    recorder.setRunning(true);
    beat(120, 160);
    recorder.setRunning(false);
    expect(log()).toHaveLength(1);
    expect(log()[0]).toMatchObject({ date: '2026-12-07', durationSec: 120, avg: 160, max: 160 });
    expect(log()[0].coveredSec).toBeGreaterThanOrEqual(119);
    expect(recorder.snapshot().recoveryUntil).not.toBeNull();
    expect(data.size).toBe(0);
    beat(59, 140);
    expect(log()[0].recovery).toBeUndefined();
    beat(2, 133);
    expect(log()[0].recovery).toBe(27);
    expect(recorder.snapshot().recoveryUntil).toBeNull();
  });

  it('guarda el pulso durante el WOD sin las pausas y dice qué cronómetro es, para casarlo con los parciales', () => {
    const { recorder, beat, wait, log } = setup();
    expect(recorder.runMark()).toBeNull();
    recorder.setRunning(true);
    beat(60, 140);
    recorder.setRunning(false);
    wait(100);
    recorder.setRunning(true);
    beat(60, 170);
    expect(recorder.runMark()).toEqual({ startedAt: 0, activeSec: 120 });
    recorder.setRunning(false);
    expect(log()[0].during).toHaveLength(24);
    expect(log()[0].during![5]).toBe(140);
    expect(log()[0].during![18]).toBe(170);
    recorder.finish();
    expect(recorder.runMark()).toBeNull();
  });

  it('una pausa no cuenta y sigue siendo el mismo WOD', () => {
    const { recorder, beat, wait, log } = setup();
    recorder.setRunning(true);
    beat(70, 150);
    recorder.setRunning(false);
    wait(100);
    recorder.setRunning(true);
    beat(70, 150);
    recorder.setRunning(false);
    expect(log()).toHaveLength(1);
    expect(log()[0].durationSec).toBe(140);
    recorder.finish();
    recorder.setRunning(true);
    beat(70, 150);
    recorder.finish();
    expect(log()).toHaveLength(2);
  });

  it('guarda de qué entreno es; el nombre que le pongas manda y un registro borrado no vuelve', () => {
    const { recorder, beat, log, env } = setup();
    recorder.setRunning(true, 'Fran');
    beat(70, 150);
    recorder.setRunning(false);
    expect(log()[0].label).toBe('Fran');
    env.save({ ...log()[0], label: 'Row · Wall Ball', updatedAt: 71_000 });
    recorder.setRunning(true, 'Fran');
    beat(70, 150);
    recorder.setRunning(false);
    expect(log()).toHaveLength(1);
    expect(log()[0]).toMatchObject({ label: 'Row · Wall Ball', durationSec: 140 });
    env.save({ ...log()[0], deleted: true, updatedAt: 141_000 });
    recorder.setRunning(true);
    beat(70, 150);
    recorder.setRunning(false);
    expect(log()).toHaveLength(1);
    expect(log()[0].deleted).toBe(true);
    expect(log()[0].durationSec).toBe(140);
  });

  it('sin pulsera no guarda nada', () => {
    const { recorder, wait, saved } = setup();
    recorder.setRunning(true);
    wait(600);
    recorder.finish();
    expect(saved).toEqual([]);
  });

  it('si en el minuto no hay pulso no se inventa la bajada', () => {
    const { recorder, beat, log } = setup();
    recorder.setRunning(true);
    beat(90, 160);
    recorder.setRunning(false);
    beat(80, 150, 'reconnecting');
    expect(recorder.snapshot().recoveryUntil).toBeNull();
    beat(70, 100);
    expect(log()[0].recovery).toBeUndefined();
  });

  it('si la app se cierra a medias, recupera lo grabado', () => {
    const { recorder, env, beat, log } = setup();
    recorder.setRunning(true);
    beat(200, 155);
    // Se cierra sin parar: otra instancia (la app al volver a abrirse) encuentra el borrador.
    const reopened = createWodHeartRecorder({ ...env, monitor: { ...env.monitor, subscribe: () => () => {} } });
    reopened.recover();
    expect(log()).toHaveLength(1);
    expect(log()[0].durationSec).toBeGreaterThanOrEqual(195);
    reopened.recover();
    expect(log()).toHaveLength(1);
  });

  describe('la curva de los 5 minutos', () => {
    /** Un WOD de 2 minutos a 170 y luego `seconds` segundos de bajada, una lectura por segundo, de 170 a 80. */
    const afterWod = (seconds: number, status = 'connected') => {
      const s = setup();
      s.recorder.setRunning(true);
      s.beat(120, 170);
      s.recorder.setRunning(false);
      for (let i = 1; i <= seconds; i++) s.beat(1, Math.round(170 - 90 * (1 - Math.exp(-i / 90))), status);
      return s;
    };

    it('guarda la curva si se mide entera, con la cifra de 1 minuto intacta', () => {
      const { log, recorder } = afterWod(300);
      const record = log()[0];
      expect(record.after).toHaveLength(61);
      expect(isFullCurve(record.after)).toBe(true);
      expect(record.after?.[0]).toBe(170);
      expect(record.after?.[60]).toBeLessThan(record.after?.[12] ?? 0);
      expect(record.recovery).toBeGreaterThan(0);
      expect(recorder.snapshot().curveUntil).toBeNull();
    });

    it('un corte corto no la rompe', () => {
      const s = setup();
      s.recorder.setRunning(true);
      s.beat(120, 170);
      s.recorder.setRunning(false);
      s.beat(100, 150);
      s.beat(30, 150, 'reconnecting');
      s.beat(170, 110);
      s.beat(1, 100);
      expect(isFullCurve(s.log()[0].after)).toBe(true);
    });

    it('se va guardando cada minuto: aunque la app se cierre a medias, queda lo medido', () => {
      const { log, recorder } = afterWod(59);
      expect(log()[0].after).toBeUndefined();
      const later = afterWod(130);
      expect(hasCurve(later.log()[0].after)).toBe(true);
      expect(lastSlot(later.log()[0].after!)).toBe(24);
      expect(later.recorder.snapshot().curveKey).not.toBeNull();
      expect(recorder.snapshot().curveKey).not.toBeNull();
    });

    it('al ocultarse la app se guarda lo que vaya', () => {
      const { log, recorder } = afterWod(100);
      recorder.persist();
      expect(lastSlot(log()[0].after!)).toBe(20);
    });

    it('si otro WOD la corta, queda lo medido y la cifra de 1 minuto', () => {
      const { log, recorder, beat } = afterWod(150);
      // Se cierra ese WOD y se empieza otro antes de los 5 minutos.
      recorder.finish();
      recorder.setRunning(true);
      expect(recorder.snapshot().curveUntil).toBeNull();
      beat(70, 160);
      recorder.setRunning(false);
      expect(log()).toHaveLength(2);
      expect(lastSlot(log()[0].after!)).toBe(30);
      expect(log()[0].recovery).toBeGreaterThan(0);
    });

    it('«Terminar ya» deja de medir y guarda hasta ahí, sin aviso', () => {
      const { log, recorder, beat } = afterWod(200);
      recorder.stopMeasuring();
      beat(120, 90);
      expect(lastSlot(log()[0].after!)).toBe(40);
      expect(recorder.snapshot()).toMatchObject({ curveUntil: null, curveKey: null, curveNote: null });
    });

    it('si el pulso se pierde justo al cumplirse el minuto, la cifra sale de la curva', () => {
      const s = setup();
      s.recorder.setRunning(true);
      s.beat(120, 170);
      s.recorder.setRunning(false);
      s.beat(55, 150);
      s.beat(1, 150, 'reconnecting');
      s.beat(70, 140);
      expect(s.log()[0].recovery).toBeGreaterThan(0);
    });

    it('si la pulsera calla justo al final, tick cierra la curva con lo medido, pasado el margen de la última lectura', () => {
      const { log, recorder, wait } = afterWod(296);
      wait(6);
      recorder.tick();
      expect(recorder.snapshot().curveUntil).not.toBeNull();
      wait(6);
      recorder.tick();
      expect(isFullCurve(log()[0].after)).toBe(true);
      expect(recorder.snapshot().curveNote).toEqual({ kind: 'saved' });
    });

    it('si deja de llegar pulso, al cumplirse los 5 minutos dice hasta dónde se guardó', () => {
      // La pantalla se apaga al segundo 90 y no vuelve a llegar nada.
      const { log, recorder, wait } = afterWod(90);
      wait(300);
      recorder.tick();
      expect(lastSlot(log()[0].after!)).toBe(18);
      expect(recorder.snapshot().curveNote).toEqual({ kind: 'partial', sec: 90 });
      recorder.dismissCurveNote();
      expect(recorder.snapshot().curveNote).toBeNull();
    });

    it('si tras parar no llega nada, lo dice y no guarda curva', () => {
      const { log, recorder, wait } = afterWod(20);
      wait(300);
      recorder.tick();
      expect(log()[0].after).toBeUndefined();
      expect(recorder.snapshot().curveNote).toEqual({ kind: 'empty' });
    });

    it('si al parar no llega pulso, dice que no ha podido empezar; sin pulsera no dice nada', () => {
      const s = setup();
      s.recorder.setRunning(true);
      s.beat(120, 170);
      s.wait(30);
      s.recorder.setRunning(false);
      expect(s.recorder.snapshot()).toMatchObject({ curveUntil: null, curveNote: { kind: 'no-start' } });
      const none = setup();
      none.recorder.setRunning(true);
      none.wait(600);
      none.recorder.setRunning(false);
      expect(none.recorder.snapshot().curveNote).toBeNull();
      // Pulsera puesta pero sin una sola lectura en todo el WOD.
      const mute = setup();
      mute.beat(1, 100, 'reconnecting');
      mute.recorder.setRunning(true);
      mute.wait(600);
      mute.recorder.setRunning(false);
      expect(mute.recorder.snapshot().curveNote).toEqual({ kind: 'no-start' });
    });

    it('arrancar otro reloj borra el aviso anterior', () => {
      const done = afterWod(300);
      expect(done.recorder.snapshot().curveNote).toEqual({ kind: 'saved' });
      done.recorder.setRunning(true);
      expect(done.recorder.snapshot().curveNote).toBeNull();
    });

    it('el nombre que le pongas mientras se mide se conserva', () => {
      const s = setup();
      s.recorder.setRunning(true, 'Fran');
      s.beat(120, 170);
      s.recorder.setRunning(false);
      s.beat(100, 140);
      s.env.save({ ...s.log()[0], label: 'Cindy', updatedAt: 220_500 });
      s.beat(201, 100);
      expect(s.log()[0].label).toBe('Cindy');
      expect(isFullCurve(s.log()[0].after)).toBe(true);
    });
  });
});