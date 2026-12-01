import { describe, expect, it, vi } from 'vitest';
import type { AthleteProfile, WodHeartRecord } from '../data/athlete/types';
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

  it('si se pierde la conexión no se inventa la bajada', () => {
    const { recorder, beat, log } = setup();
    recorder.setRunning(true);
    beat(90, 160);
    recorder.setRunning(false);
    beat(1, 150, 'reconnecting');
    beat(70, 100);
    expect(log()[0].recovery).toBeUndefined();
    expect(recorder.snapshot().recoveryUntil).toBeNull();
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
});
