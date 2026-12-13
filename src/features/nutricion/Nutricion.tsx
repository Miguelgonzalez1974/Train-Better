import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { NutritionPrefs } from '../../data/athlete/types';
import { toLocalIsoDate } from '../../engine/periodization';
import { BodyweightCard } from '../dashboard/BodyweightCard';
import { Modal } from '../shell/Modal';
import { DiarioView } from './DiarioView';
import { ScreenRex } from '../dashboard/ScreenRex';
import { handoff } from '../../lib/handoff';
import { rexBus } from '../../lib/rexBus';
import { computeWeekDays, mondayOf, type WeekDay } from './nutritionData';
import type { NutritionShared } from './shared';

/**
 * Módulo de nutrición en una sola pantalla: el diario del día. Apuntas lo que comes y se llenan los anillos de proteína
 * e hidratos frente a lo que te toca hoy. Lee del entreno el tipo de día. Ver `engine/mealPlan.ts`.
 */
export function Nutricion() {
  const [profile, setProfile] = useState(() => athleteRepository.getProfile());
  const [history] = useState(() => athleteRepository.getHistory());
  const [bodyweightLog, setBodyweightLog] = useState(() => athleteRepository.getBodyweightLog());
  const [showWeight, setShowWeight] = useState(false);
  // RexLab: abrir el peso, o refrescarlo tras apuntarlo desde la caja.
  useEffect(() => rexBus.on('nutri-weight', (p) => (p === 'refresh' ? setBodyweightLog(athleteRepository.getBodyweightLog()) : setShowWeight(true))), []);
  const todayIso = toLocalIsoDate(new Date());
  // Desde el Dashboard se puede llegar mirando un día pasado ('dia:yyyy-mm-dd'); el diario recoge después el aviso.
  const [selectedIso, setSelectedIso] = useState(() => {
    const act = handoff.peek('nutri-act');
    return act?.startsWith('dia:') ? act.slice(4) : todayIso;
  });

  const weekCache = useRef(new Map<string, WeekDay[]>());
  const getWeek = useCallback(
    (anyIsoInWeek: string) => {
      const monday = mondayOf(anyIsoInWeek);
      const cached = weekCache.current.get(monday);
      if (cached) return cached;
      const week = computeWeekDays(profile, history, anyIsoInWeek);
      weekCache.current.set(monday, week);
      return week;
    },
    [profile, history],
  );

  const latest = useMemo(() => [...bodyweightLog].sort((a, b) => a.date.localeCompare(b.date)).pop(), [bodyweightLog]);
  const prefs = profile.nutritionPrefs ?? {};

  const updatePrefs = useCallback((update: (p: NutritionPrefs) => NutritionPrefs) => {
    // Se relee el perfil justo antes de escribir: otra pestaña o el sincronizador pueden haberlo tocado desde que se montó esta.
    const fresh = athleteRepository.getProfile();
    const next = update(fresh.nutritionPrefs ?? {});
    athleteRepository.saveProfile({ ...fresh, nutritionPrefs: next });
    setProfile((prev) => ({ ...prev, nutritionPrefs: next }));
  }, []);

  const openWeight = useCallback(() => setShowWeight(true), []);
  const shared: NutritionShared | null = latest ? { profile, history, weightKg: latest.kg, bodyweightLog, openWeight, prefs, todayIso, updatePrefs, getWeek } : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Cabecera igual que en las otras pestañas: el título y, con peso, la línea del día (fecha, tipo de día y peso) la pone el diario. */}
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-white">Nutrición</h1>
        {!shared && <p className="mt-1 text-sm text-neutral-400">Lo que llevas comido frente a lo que te toca hoy.</p>}
      </header>

      {!shared ? (
        <div className="flex flex-col gap-3 pb-44">
          <ScreenRex id="nutricion-sin-peso" screen="nutricion" lead="Nutrición." text="Para calcular lo que te toca cada día primero necesito tu peso. Apúntalo aquí y lo preparo." tone="mid" />
          <div className="card p-4 text-sm text-neutral-300">
            <p className="mb-3">Los objetivos de cada día se calculan por kilo de peso corporal, así que primero necesito tu peso.</p>
            <BodyweightCard log={bodyweightLog} onChange={setBodyweightLog} embedded />
          </div>
        </div>
      ) : (
        <DiarioView shared={shared} iso={selectedIso} onChangeIso={setSelectedIso} />
      )}

      {showWeight && (
        <Modal open onClose={() => setShowWeight(false)} title="Peso corporal">
          <BodyweightCard log={bodyweightLog} onChange={setBodyweightLog} embedded />
        </Modal>
      )}
    </div>
  );
}
