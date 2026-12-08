import { Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AthleteProfile } from '../../data/athlete/types';
import { buildSeasonMap, type MapBar, type MapKind } from '../../engine/seasonMap';

/**
 * El mapa de la temporada: una línea de tiempo con los bloques del macro, el programa de fuerza, la rampa y el modo competición; debajo, las fechas
 * que importan (competición y metas en kilos) como puntos con su nombre y su fecha, y una raya roja en hoy. Tocar un elemento cuenta su detalle.
 * Todo se lee del perfil (`engine/seasonMap.ts`); aquí solo se pinta.
 */

const BAR_CLASS: Record<MapKind, string> = {
  macro: 'bg-info/20 text-info',
  programa: 'bg-good/15 text-good',
  rampa: 'bg-white/10 text-neutral-300',
  modo: 'bg-warn/20 text-warn',
};
const PEAK_CLASS = 'bg-warn/20 text-warn';

const LANE_H = 28;
const LANE_GAP = 6;
const AXIS_H = 20;
const FLAG_H = 44;

function barClass(b: MapBar): string {
  return b.kind === 'macro' && b.peak ? PEAK_CLASS : BAR_CLASS[b.kind];
}

/** El texto que cabe en una barra: el modo competición, si es estrecho, se queda en «Compite»; si ni eso cabe, solo la copa. */
function barText(b: MapBar): string {
  if (b.widthPct <= 7) return '';
  if (b.kind === 'modo' && b.widthPct < 22) return '';
  if (b.kind === 'modo' && b.widthPct < 34) return 'Compite';
  return b.label;
}

export function SeasonMapFull({ profile, todayIso }: { profile: AthleteProfile; todayIso: string }) {
  const map = useMemo(() => buildSeasonMap(profile, todayIso), [profile, todayIso]);
  const [selected, setSelected] = useState<string | null>(null);
  if (!map) return null;

  const detail = [...map.bars, ...map.flags].find((x) => x.id === selected)?.detail ?? null;
  const barsTop = AXIS_H;
  const flagsTop = barsTop + map.lanes * (LANE_H + LANE_GAP) + 6;
  const height = flagsTop + map.flagRows * FLAG_H;
  const todayLeft = `${map.todayPct}%`;
  const range = `${map.months[0]?.label ?? ''} → ${map.months[map.months.length - 1]?.label ?? ''}`;

  return (
    <section className="flex flex-col gap-2 rounded-[18px] border border-white/[0.07] bg-white/[0.03] px-3.5 pb-3 pt-3.5" aria-label="Tu temporada" data-testid="season-map">
      <div className="flex items-baseline justify-between">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-neutral-500">Tu temporada</p>
        <p className="text-xs text-neutral-500">{range}</p>
      </div>

      <div className="relative w-full" style={{ height }} role="group" aria-label="Línea de tiempo de la temporada">
        {map.months.filter((m) => Math.abs(m.pct - map.todayPct) >= 5).map((m) => (
          <span key={`${m.label}-${m.pct}`} className="absolute top-0 border-l border-white/[0.06] pl-1 text-[10.5px] text-neutral-500" style={{ left: `${m.pct}%`, height: flagsTop - 4 }}>
            {m.label}
          </span>
        ))}

        {map.bars.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setSelected(selected === b.id ? null : b.id)}
            aria-label={b.label}
            aria-pressed={selected === b.id}
            className={`absolute flex items-center truncate rounded-[9px] px-2 text-left text-[11px] font-bold transition-shadow ${barClass(b)} ${
              selected === b.id ? 'ring-1 ring-white' : 'hover:ring-1 hover:ring-white/30'
            } ${b.current ? '' : 'opacity-80'}`}
            style={{ left: `${b.startPct}%`, width: `${b.widthPct}%`, top: barsTop + b.lane * (LANE_H + LANE_GAP), height: LANE_H }}
          >
            {b.kind === 'modo' && !barText(b) && b.widthPct > 7 ? <Trophy size={13} strokeWidth={2.5} className="mx-auto shrink-0" aria-hidden="true" /> : barText(b)}
          </button>
        ))}

        {map.flags.map((f) => {
          // Los puntos pegados a un borde se alinean hacia dentro para no salirse.
          const right = f.pct > 86;
          const left = f.pct < 10;
          const comp = f.kind === 'competicion';
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelected(selected === f.id ? null : f.id)}
              aria-label={f.label}
              aria-pressed={selected === f.id}
              className={`absolute flex flex-col ${right ? 'items-end text-right' : left ? 'items-start text-left' : 'items-center text-center'} text-[10.5px] leading-tight`}
              style={{ left: right ? undefined : `${f.pct}%`, right: right ? 0 : undefined, transform: right || left ? undefined : 'translateX(-50%)', top: flagsTop + f.row * FLAG_H }}
            >
              <span className={`mb-1 h-2.5 w-2.5 rounded-full ${comp ? 'bg-brand-gold' : 'bg-good'} ${selected === f.id ? 'ring-2 ring-white/70' : ''}`} />
              <span className={`whitespace-nowrap font-semibold ${comp ? 'text-brand-gold' : 'text-neutral-200'}`}>{f.name}</span>
              <span className="whitespace-nowrap text-neutral-500">{f.date}</span>
            </button>
          );
        })}

        <div className="pointer-events-none absolute w-0.5 rounded-full bg-bad" style={{ left: todayLeft, top: 14, height: flagsTop - 10 }} aria-hidden="true" />
        <span className="pointer-events-none absolute top-0 -translate-x-1/2 text-[10.5px] font-bold text-bad" style={{ left: todayLeft }}>
          hoy
        </span>
      </div>

      {detail && (
        <p className="rounded-lg bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-neutral-300" aria-live="polite">
          {detail}
        </p>
      )}
    </section>
  );
}
