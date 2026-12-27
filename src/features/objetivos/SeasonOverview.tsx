import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PersonalRecords } from '../../data/athlete/types';
import { formatIsoDateShort } from '../../lib/dateFormat';
import { TEMPORADA_BLOCK_LABEL, TEMPORADA_END, TEMPORADA_START, TEMPORADA_WEEKS, temporadaMonday, type TemporadaBlock, type TemporadaWeek } from '../../engine/temporada2027';
import { seasonBars, seasonStretches, seasonWeekDays } from '../../engine/temporada2027View';

const COLOR: Record<TemporadaBlock, string> = {
  tests: 'bg-neutral-400',
  base: 'bg-info',
  tecnica: 'bg-purple-400',
  santa: 'bg-good',
  fuerza: 'bg-brand-gold',
  pico: 'bg-brand-orange',
  cierre: 'bg-neutral-600',
};

const MONTH = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «11 ene» sin el día de la semana. */
const dayMonth = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTH[Number(iso.slice(5, 7)) - 1]}`;

function strengthText(w: TemporadaWeek): string {
  if (w.block === 'tests') return 'Máximos';
  if (w.block === 'cierre') return 'Descanso';
  return `${w.sets}×${w.reps} al ${w.pct} %${w.soft ? ' · suave' : ''}`;
}

/** Las 26 barras: color por bloque, alto por la carga, apagadas las semanas suaves. Al tocar una se enseña su semana. */
function Bars({ selected, currentWeek, onSelect }: { selected: number; currentWeek: number | null; onSelect: (n: number) => void }) {
  const bars = seasonBars();
  return (
    <div>
      <div className="flex h-24 items-end gap-[2px]" role="group" aria-label="Las 26 semanas">
        {bars.map(({ week, height }) => (
          <button
            key={week.n}
            type="button"
            onClick={() => onSelect(week.n)}
            aria-label={`Semana ${week.n}, ${TEMPORADA_BLOCK_LABEL[week.block]}`}
            aria-pressed={selected === week.n}
            data-testid={`season-bar-${week.n}`}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className={`block w-full rounded-t-[3px] ${COLOR[week.block]} ${selected === week.n ? 'outline outline-2 outline-offset-1 outline-white' : week.soft ? 'opacity-40' : ''}`}
              style={{ height: `${Math.round(height * 100)}%` }}
            />
          </button>
        ))}
      </div>
      {/* Dónde estás hoy y en qué mes cae cada barra. */}
      <div className="mt-1 flex gap-[2px]" aria-hidden="true">
        {bars.map(({ week }) => (
          <span key={week.n} className={`h-1 min-w-0 flex-1 rounded-full ${currentWeek === week.n ? 'bg-white' : 'bg-transparent'}`} />
        ))}
      </div>
      <div className="flex gap-[2px]" aria-hidden="true">
        {bars.map(({ week, monday }, i) => (
          <span key={week.n} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-[10px] text-neutral-500">
            {i === 0 || bars[i - 1].monday.slice(5, 7) !== monday.slice(5, 7) ? MONTH[Number(monday.slice(5, 7)) - 1] : ''}
          </span>
        ))}
      </div>
      <p className="mt-1 text-[11px] leading-snug text-neutral-500">Cuanto más alta, más carga. Las apagadas son semanas suaves (descarga) y las grises, de tests.</p>
    </div>
  );
}

/** Los seis días de la semana elegida, con lo que el plan tiene escrito. */
function WeekDetail({ n, prs, onSelect }: { n: number; prs: PersonalRecords; onSelect: (n: number) => void }) {
  const week = TEMPORADA_WEEKS[n - 1];
  const days = seasonWeekDays(n, prs);
  const step = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-neutral-300 disabled:opacity-30';
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3" data-testid="season-week">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onSelect(n - 1)} disabled={n === 1} aria-label="Semana anterior" className={step}>
          <ChevronLeft size={16} />
        </button>
        <div className="min-w-0 flex-1 text-center leading-tight">
          <p className="text-sm font-bold text-white">
            Semana {n} · {TEMPORADA_BLOCK_LABEL[week.block]}
            {week.soft && week.block !== 'santa' ? ' · suave' : ''}
          </p>
          <p className="text-[11px] text-neutral-500">
            {dayMonth(days[0].date)} – {dayMonth(days[5].date)}
          </p>
        </div>
        <button type="button" onClick={() => onSelect(n + 1)} disabled={n === TEMPORADA_WEEKS.length} aria-label="Semana siguiente" className={step}>
          <ChevronRight size={16} />
        </button>
      </div>
      <ul className="mt-2 divide-y divide-white/5">
        {days.map((day) => (
          <li key={day.date} className="flex gap-3 py-2">
            <span className="w-12 shrink-0 text-xs font-semibold text-neutral-400">{formatIsoDateShort(day.date).split(' ').slice(0, 2).join(' ')}</span>
            <div className="min-w-0 flex-1">
              {day.lines.map((line, i) => (
                <p key={i} className="whitespace-pre-line text-xs leading-relaxed text-neutral-200">
                  {line.label !== 'Descanso' && <span className="mr-1 text-neutral-500">{line.label}:</span>}
                  {line.text}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Los bloques con sus fechas: al tocar uno se salta a su primera semana. */
function Stretches({ selected, onSelect }: { selected: number; onSelect: (n: number) => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {seasonStretches().map((s) => {
        const weeks = s.to - s.from + 1;
        return (
          <li key={s.from}>
            <button
              type="button"
              onClick={() => onSelect(s.from)}
              className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${selected >= s.from && selected <= s.to ? 'border-white/30 text-white' : 'border-white/10 text-neutral-300'}`}
            >
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${COLOR[s.block]}`} />
              <span className="min-w-0 flex-1 font-semibold">{TEMPORADA_BLOCK_LABEL[s.block]}</span>
              <span className="num shrink-0 text-neutral-500">
                {dayMonth(s.start)} – {dayMonth(s.end)}
              </span>
              <span className="num w-12 shrink-0 text-right text-neutral-500">{weeks === 1 ? '1 sem.' : `${weeks} sem.`}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Las 26 semanas en una lista: semana, lunes, fuerza y oly. */
function WeekList({ currentWeek, onSelect }: { currentWeek: number | null; onSelect: (n: number) => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {TEMPORADA_WEEKS.map((w) => (
        <li key={w.n}>
          <button
            type="button"
            onClick={() => onSelect(w.n)}
            className={`num grid w-full grid-cols-[28px_64px_1fr_auto] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${currentWeek === w.n ? 'border-brand-orange text-white' : 'border-white/10 text-neutral-300'}`}
          >
            <span className="font-semibold">{w.n}</span>
            <span className="text-neutral-500">{formatIsoDateShort(temporadaMonday(w.n))}</span>
            <span>{strengthText(w)}</span>
            <span className="text-neutral-500">{w.olyPct ? `oly ${w.olyPct} %` : ''}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * La temporada de un vistazo: las 26 semanas en barras, los días de la que toques, los bloques con sus fechas y, plegada, la lista.
 * Se abre en la semana de hoy (o en la primera si aún no ha empezado).
 */
export function SeasonOverview({ prs, currentWeek }: { prs: PersonalRecords; currentWeek: number | null }) {
  const [selected, setSelected] = useState(currentWeek ?? 1);
  const [listOpen, setListOpen] = useState(false);
  const current = currentWeek ? TEMPORADA_WEEKS[currentWeek - 1] : null;

  function selectFromBelow(n: number) {
    setSelected(n);
    document.querySelector('[data-testid=season-week]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-base font-extrabold text-white" data-testid="season-now">
        {current ? `Estás en la semana ${current.n} de 26 · ${TEMPORADA_BLOCK_LABEL[current.block]}` : `Del ${formatIsoDateShort(TEMPORADA_START)} al ${formatIsoDateShort(TEMPORADA_END)}`}
      </p>
      <Bars selected={selected} currentWeek={currentWeek} onSelect={setSelected} />
      <WeekDetail n={selected} prs={prs} onSelect={setSelected} />
      <p className="text-[11px] leading-snug text-neutral-500">
        Kilos de fuerza y oly con tus marcas de hoy: cuando cambien, cambian. El WOD va con los pesos de su programación; si ese día marcas una molestia, sale otro que la respete. Los accesorios se ven en la sesión.
      </p>
      <Stretches selected={selected} onSelect={selectFromBelow} />
      <button
        type="button"
        onClick={() => setListOpen((o) => !o)}
        aria-expanded={listOpen}
        className="flex items-center justify-center gap-1 text-xs font-semibold text-neutral-400"
      >
        <ChevronDown size={14} className={listOpen ? 'rotate-180' : ''} />
        {listOpen ? 'Ocultar la lista' : 'Las 26 semanas en lista'}
      </button>
      {listOpen && <WeekList currentWeek={currentWeek} onSelect={selectFromBelow} />}
    </div>
  );
}
