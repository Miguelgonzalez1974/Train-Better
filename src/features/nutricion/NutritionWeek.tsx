import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MACRO_COLOR, parseIso, type WeekDay } from './nutritionData';

const LETTER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Un aro pequeño por día: verde si lo cubriste, del color de la proteína a medias, vacío si no hay nada (o aún no ha llegado). */
function MiniRing({ ratio, covered, selected }: { ratio: number | null; covered: boolean; selected: boolean }) {
  const size = 30;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <span className={`relative flex rounded-full ${selected ? 'outline outline-2 outline-offset-2 outline-white' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-white/[0.08]" />
        {ratio !== null && ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${Math.min(1, ratio) * circ} ${circ}`}
            className={covered ? 'stroke-good' : ''}
            style={covered ? undefined : { stroke: MACRO_COLOR.protein }}
          />
        )}
      </svg>
    </span>
  );
}

/**
 * «Tu semana» en Nutrición: los siete días con un aro de lo que cubriste cada uno. Tocar un día lo abre; las flechas cambian de semana.
 * Los días que aún no han llegado salen vacíos.
 */
export function NutritionWeek({
  week,
  selectedIso,
  todayIso,
  coverage,
  onPick,
  onShiftWeek,
}: {
  week: WeekDay[];
  selectedIso: string;
  todayIso: string;
  coverage: (day: WeekDay) => { ratio: number; covered: boolean } | null;
  onPick: (iso: string) => void;
  onShiftWeek: (deltaWeeks: number) => void;
}) {
  const first = parseIso(week[0].iso);
  const last = parseIso(week[week.length - 1].iso);
  const month = (d: Date) => d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  const range = first.getMonth() === last.getMonth() ? `${first.getDate()} – ${last.getDate()} ${month(last)}` : `${first.getDate()} ${month(first)} – ${last.getDate()} ${month(last)}`;
  return (
    <section data-testid="nutrition-week" className="rounded-2xl bg-white/[0.045] px-4 pb-3 pt-3" aria-label="Tu semana">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-neutral-500">Tu semana</span>
        <span className="flex items-center gap-1 text-[11px] text-neutral-400">
          <button onClick={() => onShiftWeek(-1)} aria-label="Semana anterior" className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/5 hover:text-white">
            <ChevronLeft size={15} />
          </button>
          <span className="num">{range}</span>
          <button onClick={() => onShiftWeek(1)} aria-label="Semana siguiente" className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/5 hover:text-white">
            <ChevronRight size={15} />
          </button>
        </span>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1">
        {week.map((d) => {
          const cov = d.iso <= todayIso ? coverage(d) : null;
          const selected = d.iso === selectedIso;
          const isToday = d.iso === todayIso;
          return (
            <button
              key={d.iso}
              onClick={() => onPick(d.iso)}
              aria-label={`${d.iso}${cov ? `, ${Math.round(cov.ratio * 100)} % cubierto` : ''}`}
              aria-pressed={selected}
              className="flex flex-col items-center gap-1 py-0.5"
            >
              <MiniRing ratio={cov?.ratio ?? null} covered={Boolean(cov?.covered)} selected={selected} />
              <span className={`text-[10px] font-bold ${selected || isToday ? 'text-white' : 'text-neutral-500'}`}>{LETTER[d.weekdayIndex]}</span>
              <span className={`num text-[10px] ${isToday ? 'font-bold text-white' : 'text-neutral-600'}`}>{parseIso(d.iso).getDate()}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
