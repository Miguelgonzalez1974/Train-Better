import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Ghost, Moon, Shuffle } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { AthleteProfile, DailySession, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { generateSessionForDate, hasActiveTrainingStructure } from '../../engine/generateSession';
import { getWeekdayIndex, toLocalIsoDate } from '../../engine/periodization';
import { isRestMarked, withRestMarked, withRestUnmarked } from '../../engine/restDays';
import { applyRepeatedWod, listRepeatableWods } from '../../engine/wodRepeat';
import { Modal } from '../shell/Modal';
import { clockPropsFor } from './clockProps';
import { CompanionDayBlock } from './CompanionDayBlock';
import { DaySessionBlocks } from './DaySessionBlocks';
import { TestPostponed } from './LevelTestCards';
import { PastDayDeck } from './PastDayDeck';
import { RepeatWodModal } from './RepeatWodModal';
import { TrainingTimer } from './TrainingTimer';
import { DAY_LABELS, plannedForPastDate, sessionForDate } from './weekDays';
import { ensureWeekLocked } from './weeklyLock';

/** Botón discreto con la luna para marcar (o quitar) un descanso elegido. */
function RestButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-colors duration-200 hover:bg-white/[0.08]"
    >
      <Moon size={13} strokeWidth={2.5} aria-hidden="true" />
      {children}
    </button>
  );
}

interface WeekDayModalProps {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  goals: Goal[];
  /** El día que se abre (no hecho: los días hechos se miran en el Dashboard). */
  date: Date;
  todayIso: string;
  onClose: () => void;
  /** Se registró un día pasado que se había quedado sin apuntar: el padre vuelve a leer el historial. */
  onLoggedDay?: () => void;
  /** Se avisa de que las tarjetas de anotar un día pasado están abiertas (el padre esconde a Rex mientras tanto). */
  onLoggingChange?: (open: boolean) => void;
  /** Se marcó o se quitó un descanso elegido, o se cambió el WOD de ese día: el padre vuelve a leer el perfil. */
  onRestChange?: () => void;
  /** «Hice otra cosa» en un día pasado sin apuntar: el padre abre «Añadir entreno» para ese día (solo el Dashboard lo ofrece). */
  onAddOther?: (iso: string) => void;
}

/**
 * La ventana de un día de la semana sobre el que se actúa: un día que aún no ha llegado (su sesión con todos los bloques, «Otro WOD», «Repetir WOD fantasma»
 * y el crono de ese día), uno pasado sin apuntar (registrarlo o marcarlo como descanso) u hoy (marcar el descanso). Es la misma en la tira de Planificación y
 * en la de semana del Dashboard.
 */
export function WeekDayModal({ profile, history, goals, date, todayIso, onClose, onLoggedDay, onLoggingChange, onRestChange, onAddOther }: WeekDayModalProps) {
  const dateIso = toLocalIsoDate(date);
  const label = DAY_LABELS[getWeekdayIndex(date)];
  /** Las tarjetas de registrar este día pasado abiertas. */
  const [logging, setLogging] = useState(false);
  /** Aviso de «Otro WOD» en la ventana (por ejemplo, que ese WOD está fijado). */
  const [wodNote, setWodNote] = useState<string | null>(null);
  /** El selector «Repetir un WOD que ya hice» abierto. */
  const [repeatOpen, setRepeatOpen] = useState(false);
  useEffect(() => {
    onLoggingChange?.(logging);
    return () => onLoggingChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logging]);
  useEffect(() => {
    setWodNote(null);
    setRepeatOpen(false);
  }, [dateIso]);
  const repeatableWods = useMemo(() => (repeatOpen ? listRepeatableWods(history, profile) : []), [repeatOpen, history, profile]);

  const entry = history.find((h) => h.date === dateIso);
  const isPast = dateIso < todayIso;
  const isToday = dateIso === todayIso;

  const preview = useMemo<DailySession | null>(() => {
    if (isToday || isPast || entry) return null;
    return sessionForDate(profile, history, goals, date);
  }, [dateIso, profile, history, goals]); // eslint-disable-line react-hooks/exhaustive-deps

  // El crono de la vista previa de otro día: cronometra el WOD de ese día (con su cinta y su fantasma) y no guarda nada.
  const previewClock = !entry && !isPast && !isToday && preview && !preview.isRestDay && preview.source !== 'custom' ? clockPropsFor(preview, history, profile.wodGhosts ?? []) : null;

  /** Marca o quita el descanso elegido de un día (se guarda en el perfil y el padre lo relee). */
  const setRest = (iso: string, on: boolean) => {
    const current = athleteRepository.getProfile();
    athleteRepository.saveProfile(on ? withRestMarked(current, iso) : withRestUnmarked(current, iso));
    onClose();
    onRestChange?.();
  };

  /**
   * «Otro WOD» para un día que aún no ha llegado: sube la variante de ese día (`profile.regenVariants`, la misma que usa «Otro WOD» de hoy) hasta
   * que sale un WOD distinto, y deja esa sesión guardada para ese día. Si el WOD está fijado por la semana (test, referencia), lo dice y no cambia nada.
   */
  const regenerateWod = () => {
    const wodSignature = (s: DailySession | null) =>
      (s?.blocks ?? []).filter((b) => b.block === 'wod').map((b) => `${b.movementId}|${b.reps ?? ''}|${b.format ?? ''}|${b.wodPart ?? ''}`).join(';');
    const current = athleteRepository.getProfile();
    const structured = hasActiveTrainingStructure(current, dateIso);
    const locked = structured ? ensureWeekLocked(current, history, goals, dateIso) : current;
    const before = wodSignature(sessionForDate(profile, history, goals, date));
    const base = locked.regenVariants?.[dateIso] ?? 0;
    for (let k = 1; k <= 4; k++) {
      const merged = { ...(locked.regenVariants ?? {}), [dateIso]: base + k };
      const recent = Object.fromEntries(Object.keys(merged).sort().slice(-14).map((d) => [d, merged[d]]));
      const candidateProfile: AthleteProfile = { ...locked, regenVariants: recent };
      const candidate = generateSessionForDate(candidateProfile, history, date, candidateProfile.goals);
      if (wodSignature(candidate) === before) continue;
      athleteRepository.saveProfile(candidateProfile);
      athleteRepository.saveCachedSession(candidate);
      setWodNote(null);
      onRestChange?.();
      return;
    }
    setWodNote('El WOD de ese día está fijado por la semana (día de test o de referencia), así que no hay otro que dar.');
  };

  return (
    <>
      {logging && onLoggedDay && (
        <PastDayDeck
          dateIso={dateIso}
          planned={plannedForPastDate(profile, history, goals, date)}
          onClose={() => setLogging(false)}
          onSaved={() => {
            setLogging(false);
            onClose();
            onLoggedDay();
          }}
        />
      )}
      <Modal open={!logging} onClose={onClose} title={`${label} · ${dateIso}`}>
        {isPast ? (
          <div className="flex flex-col items-start gap-3">
            {isRestMarked(profile.restDates, dateIso) ? (
              <>
                <p className="text-sm text-neutral-400">Descanso elegido</p>
                <RestButton onClick={() => setRest(dateIso, false)}>Quitar la marca</RestButton>
              </>
            ) : (
              <>
                <p className="text-sm text-neutral-500">No registrado</p>
                {onLoggedDay && (
                  // Abre las mismas tarjetas que «He acabado la sesión», a pantalla completa y con la fecha de ese día.
                  <button
                    onClick={() => setLogging(true)}
                    className="rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-black shadow-md shadow-brand-orange/20 transition-all duration-200 hover:bg-brand-orange-dark"
                  >
                    Registrar este día
                  </button>
                )}
                {onAddOther && (
                  <button
                    onClick={() => onAddOther(dateIso)}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-colors duration-200 hover:bg-white/[0.08]"
                  >
                    Hice otra cosa
                  </button>
                )}
                <RestButton onClick={() => setRest(dateIso, true)}>Descansé este día</RestButton>
              </>
            )}
          </div>
        ) : isToday ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-neutral-400">{isRestMarked(profile.restDates, dateIso) ? 'Hoy es un descanso elegido.' : 'Consulta el detalle completo en «Sesión de hoy».'}</p>
            {isRestMarked(profile.restDates, dateIso) ? (
              <RestButton onClick={() => setRest(dateIso, false)}>Quitar la marca</RestButton>
            ) : (
              <RestButton onClick={() => setRest(dateIso, true)}>Hoy descanso</RestButton>
            )}
          </div>
        ) : preview?.isRestDay ? (
          <p className="text-sm text-neutral-400">Descanso</p>
        ) : preview ? (
          <>
            {preview.levelTestPostponed && (
              <div className="mb-3">
                <TestPostponed profile={profile} testKey={preview.levelTestPostponed.key} reason={preview.levelTestPostponed.reason} date={dateIso} />
              </div>
            )}
            <DaySessionBlocks session={preview} clockScope="preview" />
            {/* Cambiar el WOD de un día que aún no ha llegado (el de hoy se cambia desde RexLab). */}
            {preview.blocks.some((b) => b.block === 'wod') && (
              <div className="mt-3 flex flex-col items-start gap-2">
                <button
                  onClick={regenerateWod}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-colors duration-200 hover:bg-white/[0.08]"
                >
                  <Shuffle size={13} strokeWidth={2.5} aria-hidden="true" />
                  Otro WOD para este día
                </button>
                <button
                  onClick={() => setRepeatOpen(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-colors duration-200 hover:bg-white/[0.08]"
                >
                  <Ghost size={13} strokeWidth={2.5} aria-hidden="true" />
                  Repetir WOD fantasma
                </button>
                {wodNote && <p className="text-[11px] leading-relaxed text-warn">{wodNote}</p>}
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-neutral-400">Sin macrociclo activo ese día todavía — ese día decides tú qué hacer.</p>
        )}
        {/* El programa de fuerza (Texas) de ese día: lo hecho o la sesión prevista. */}
        <CompanionDayBlock profile={profile} history={history} dateIso={dateIso} todayIso={todayIso} />
      </Modal>
      <RepeatWodModal
        open={repeatOpen && Boolean(preview)}
        onClose={() => setRepeatOpen(false)}
        list={repeatableWods}
        onPick={(w) => {
          if (!preview) return;
          athleteRepository.saveCachedSession(applyRepeatedWod(preview, w.blocks));
          setRepeatOpen(false);
          onRestChange?.();
        }}
      />
      {previewClock && <TrainingTimer scope="preview" caps={previewClock.caps} track={previewClock.track} />}
    </>
  );
}
