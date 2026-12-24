import { useMemo } from 'react';
import { Dumbbell, Footprints, ListPlus, NotebookPen, Sparkles, Timer, TrendingUp, X, Zap, type LucideIcon } from 'lucide-react';
import type { AthleteProfile, DayPart, DayRow, DayWorkout, SessionHistoryEntry, WorkSetEntry } from '../../data/athlete/types';
import { dayDetail, type DayPr } from '../../engine/yearCalendar';
import { workoutName } from './dayEnergy';

const SECTION: Record<DayPart, { label: string; tone: string; Icon: LucideIcon }> = {
  fuerza: { label: 'Fuerza', tone: 'text-info', Icon: Dumbbell },
  oly: { label: 'Oly', tone: 'text-sleep', Icon: TrendingUp },
  wod: { label: 'WOD', tone: 'text-pink-400', Icon: Timer },
  skill: { label: 'Skill', tone: 'text-neutral-300', Icon: Sparkles },
  accesorio: { label: 'Accesorio', tone: 'text-brand-gold', Icon: ListPlus },
  nota: { label: 'Notas', tone: 'text-neutral-400', Icon: NotebookPen },
};
const ORDER: DayPart[] = ['fuerza', 'oly', 'wod', 'skill', 'accesorio', 'nota'];
const num = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

/** Lo que se hizo en un entreno añadido a mano, en una o varias líneas. */
function workoutSub(w: DayWorkout): string {
  const moves = (w.moves ?? []).map((m) => `${m.name} ${m.sets}×${m.reps}${m.kg ? ` · ${num(m.kg)} kg` : ''}`);
  return [...moves, w.wod?.trim()].filter(Boolean).join('\n');
}

function Section({ label, tone, Icon, rows }: { label: string; tone: string; Icon: LucideIcon; rows: Omit<DayRow, 'part'>[] }) {
  return (
    <section className="rounded-2xl bg-white/[0.05] px-3 py-2.5" data-testid="day-section">
      <h3 className={`mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest ${tone}`}>
        <Icon size={13} strokeWidth={2.5} aria-hidden="true" />
        {label}
      </h3>
      {rows.map((r, i) => (
        <div key={`${r.name}-${i}`} className="py-0.5">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 text-[13px] text-white">{r.name}</span>
            {r.text && (
              <span className="num max-w-[60%] shrink-0 text-right text-[13px] text-neutral-400">
                {r.text}
                {r.planned ? ' · previsto' : ''}
              </span>
            )}
          </div>
          {r.sub && <p className="whitespace-pre-line text-xs leading-snug text-neutral-500">{r.sub}</p>}
        </div>
      ))}
    </section>
  );
}

/** El panel que sube sobre el calendario con el día tocado, apartado por apartado. */
export function DayDetailSheet({
  profile,
  history,
  workLog,
  iso,
  title,
  prs,
  trained,
  onClose,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  workLog: WorkSetEntry[];
  iso: string;
  title: string;
  prs: DayPr[];
  trained: boolean;
  onClose: () => void;
}) {
  const record = useMemo(() => {
    try {
      return dayDetail(profile, history, workLog, iso);
    } catch (error) {
      console.error('No se pudo leer el día:', error);
      return null;
    }
  }, [profile, history, workLog, iso]);
  const workouts = (profile.workouts ?? []).filter((w) => w.date === iso);
  const program = (profile.companionLog ?? []).some((c) => c.date === iso && c.outcome === 'hecha');
  const meta = [record?.minutes ? `${record.minutes} min` : null, record?.rpe ? `RPE ${num(record.rpe)}` : null].filter(Boolean).join(' · ');
  const nothing = !record && workouts.length === 0 && !program;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/60" data-testid="day-sheet-detail">
      <button type="button" className="min-h-16 flex-1 cursor-default" onClick={onClose} aria-label="Cerrar el día" />
      <div className="mx-auto flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-3xl border-t border-white/10 bg-brand-bg">
        <header className="flex items-start justify-between gap-3 px-4 pb-2 pt-3">
          <div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <p className="text-xs text-neutral-400">{meta || (nothing ? (trained ? 'No queda detalle de ese día' : 'Sin entreno') : ' ')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-neutral-400 hover:bg-white/10 hover:text-white" data-testid="day-close">
            <X size={20} />
          </button>
        </header>
        <div className="flex flex-col gap-2 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {prs.map((p) => (
            <div key={p.title} className="flex items-center gap-3 rounded-2xl bg-brand-gold/15 p-3" data-testid="day-record">
              <Zap size={20} className="shrink-0 text-brand-gold" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-white">Récord: {p.title}</p>
                <p className="text-xs text-neutral-400">{p.gain}</p>
              </div>
            </div>
          ))}
          {ORDER.map((part) => {
            const rows = record?.rows.filter((r) => r.part === part) ?? [];
            return rows.length > 0 ? <Section key={part} {...SECTION[part]} rows={rows} /> : null;
          })}
          {(workouts.length > 0 || program) && (
            <Section
              label="Actividades"
              tone="text-good"
              Icon={Footprints}
              rows={[
                ...(program ? [{ name: 'Programa de fuerza' }] : []),
                ...workouts.map((w) => ({ name: workoutName(w), text: `${w.minutes} min · RPE ${num(w.rpe)}`, ...(workoutSub(w) ? { sub: workoutSub(w) } : {}) })),
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
