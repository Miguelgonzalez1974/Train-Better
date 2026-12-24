import { useEffect, useMemo, useState } from 'react';
import { BedDouble, ChevronLeft, ChevronRight, Dumbbell, X, Zap } from 'lucide-react';
import type { AthleteProfile, SessionHistoryEntry, WorkSetEntry } from '../../data/athlete/types';
import { bestWeekStreak, buildYearData, dayParts, type DayPr, type PrType } from '../../engine/yearCalendar';
import { workoutName } from './dayEnergy';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const LONG = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const FILTERS: { id: PrType | 'todo'; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'fuerza', label: 'Fuerza' },
  { id: 'oly', label: 'Oly' },
  { id: 'wod', label: 'WOD' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const dateText = (iso: string) => {
  const text = LONG.format(new Date(`${iso}T12:00:00`)).replace(',', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** El año entero en una pantalla: verde los días entrenados, amarillo con rayo los de récord. Sin mucho detalle: tocar un día lo cuenta abajo. */
export function YearCalendar({ profile, history, workLog, todayIso, onClose }: { profile: AthleteProfile; history: SessionHistoryEntry[]; workLog: WorkSetEntry[]; todayIso: string; onClose: () => void }) {
  const data = useMemo(() => buildYearData(profile, history, workLog, todayIso), [profile, history, workLog, todayIso]);
  const thisYear = Number(todayIso.slice(0, 4));
  const firstYear = useMemo(() => [...data.trained, ...data.prs.keys()].reduce((min, d) => Math.min(min, Number(d.slice(0, 4))), thisYear), [data, thisYear]);
  const [year, setYear] = useState(thisYear);
  const [filter, setFilter] = useState<PrType | 'todo'>('todo');
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const prsOf = (iso: string): DayPr[] => (data.prs.get(iso) ?? []).filter((p) => filter === 'todo' || p.type === filter);
  const inYear = (iso: string) => iso.startsWith(`${year}-`);
  const days = [...data.trained].filter(inYear).length;
  const records = [...data.prs.keys()].filter(inYear).reduce((n, iso) => n + prsOf(iso).length, 0);
  const streak = bestWeekStreak(data.trained, year);
  // Sin nada tocado se cuenta el último récord del año y, si no hay, hoy.
  const lastPr = [...data.prs.keys()].filter((d) => inYear(d) && prsOf(d).length > 0).sort().pop();
  const selected = picked && inYear(picked) ? picked : (lastPr ?? (year === thisYear ? todayIso : null));

  const nav = 'flex h-11 w-11 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30';

  function detail(iso: string) {
    const prs = prsOf(iso);
    const trained = data.trained.has(iso);
    const parts = trained && prs.length === 0 ? dayParts(profile, history, workLog, iso, workoutName) : [];
    const Icon = prs.length > 0 ? Zap : trained ? Dumbbell : BedDouble;
    return (
      <div className="flex min-h-[3.5rem] items-center gap-3 rounded-2xl bg-white/[0.05] p-2.5" data-testid="year-detail">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${prs.length > 0 ? 'bg-brand-gold/15 text-brand-gold' : trained ? 'bg-good/15 text-good' : 'bg-white/10 text-neutral-400'}`} aria-hidden="true">
          <Icon size={18} strokeWidth={2.25} />
        </span>
        <span className="min-w-0 flex-1">
          {prs.length > 0 ? (
            prs.map((p) => (
              <span key={p.title} className="block">
                <span className="block text-sm font-semibold leading-tight text-white">{p.title}</span>
                <span className="mt-0.5 block text-xs leading-tight text-neutral-400">{p.gain}</span>
              </span>
            ))
          ) : (
            <span className="block text-sm font-semibold leading-tight text-white">{trained ? 'Entreno hecho' : 'Sin entreno'}</span>
          )}
          <span className="mt-0.5 block text-xs leading-snug text-neutral-400">{[dateText(iso), ...parts].join(' · ')}</span>
        </span>
      </div>
    );
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Calendario de ${year}`} className="animate-section-in fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-brand-bg motion-reduce:animate-none" data-testid="year-calendar">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
          <span />
          <div className="flex items-center justify-center gap-1">
            <button type="button" onClick={() => setYear(year - 1)} disabled={year <= firstYear} aria-label="Año anterior" className={nav}>
              <ChevronLeft size={18} />
            </button>
            <h1 className="num text-xl font-semibold text-white">{year}</h1>
            <button type="button" onClick={() => setYear(year + 1)} disabled={year >= thisYear} aria-label="Año siguiente" className={nav}>
              <ChevronRight size={18} />
            </button>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className={nav} data-testid="year-close">
            <X size={20} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center" data-testid="year-summary">
          {[
            { value: days, label: days === 1 ? 'día' : 'días', tone: 'text-white' },
            { value: records, label: records === 1 ? 'récord' : 'récords', tone: 'text-brand-gold' },
            { value: streak, label: 'semanas seguidas', tone: 'text-white' },
          ].map((s) => (
            <div key={s.label} className="rounded-xl bg-white/[0.05] px-1 py-1.5">
              <span className={`num block text-lg font-semibold ${s.tone}`}>{s.value}</span>
              <span className="block text-[11px] text-neutral-500">{s.label}</span>
            </div>
          ))}
        </div>

        <div className="flex gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={`min-h-9 flex-1 rounded-full text-xs font-semibold ${filter === f.id ? 'bg-white text-brand-bg' : 'bg-white/[0.05] text-neutral-400'}`} data-testid={`year-filter-${f.id}`}>
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-x-2.5 gap-y-3">
          {MONTHS.map((name, month) => {
            const offset = (new Date(year, month, 1).getDay() + 6) % 7;
            const length = new Date(year, month + 1, 0).getDate();
            return (
              <section key={name} aria-label={name}>
                <h2 className="mb-1 text-[11px] font-semibold text-neutral-400">{name}</h2>
                <div className="grid grid-cols-7 gap-[2px]">
                  {Array.from({ length: offset }, (_, i) => (
                    <span key={`o${i}`} />
                  ))}
                  {Array.from({ length }, (_, i) => {
                    const iso = `${year}-${pad(month + 1)}-${pad(i + 1)}`;
                    const future = iso > todayIso;
                    const pr = prsOf(iso).length > 0;
                    const trained = data.trained.has(iso);
                    const fill = future ? 'bg-white/[0.03]' : pr ? 'bg-yellow-400' : trained ? 'bg-good' : 'bg-white/[0.09]';
                    const ring = iso === selected ? 'ring-2 ring-brand-orange' : iso === todayIso ? 'ring-[1.5px] ring-white' : '';
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={future}
                        onClick={() => setPicked(iso)}
                        aria-label={`${i + 1} de ${name.toLowerCase()}${pr ? ': récord' : trained ? ': entrenado' : ''}`}
                        className={`flex aspect-square min-h-0 w-full items-center justify-center rounded-[3px] p-0 ${fill} ${ring}`}
                        data-day={iso}
                        data-kind={pr ? 'pr' : trained ? 'done' : 'none'}
                      >
                        {pr && <Zap size={9} strokeWidth={0} fill="#1c1400" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="flex justify-center gap-4 text-[11px] text-neutral-500">
          <span className="flex items-center gap-1.5">
            <span className="h-[11px] w-[11px] rounded-[3px] bg-good" /> Entreno
          </span>
          <span className="flex items-center gap-1.5">
            <span className="flex h-[11px] w-[11px] items-center justify-center rounded-[3px] bg-yellow-400">
              <Zap size={8} strokeWidth={0} fill="#1c1400" aria-hidden="true" />
            </span>
            Récord
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-[11px] w-[11px] rounded-[3px] ring-[1.5px] ring-white" /> Hoy
          </span>
        </div>

        {selected && detail(selected)}
      </div>
    </div>
  );
}
