import type { WodHeartRecord } from '../../data/athlete/types';
import { zoneRanges } from '../../engine/wodHeart';

/** Cómo se llama y de qué color es cada zona de pulso, de la 1 a la 5. */
export const ZONE_META = [
  { name: 'Muy suave', color: '#94a3b8' },
  { name: 'Suave', color: '#60a5fa' },
  { name: 'Moderada', color: '#4ade80' },
  { name: 'Intensa', color: '#fb923c' },
  { name: 'Máxima', color: '#f87171' },
] as const;

export const zoneTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

const Dot = ({ color }: { color: string }) => <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />;

/** Una sola barra repartida por el tiempo en cada zona, de la 1 (izquierda) a la 5. */
export function ZoneBar({ zones }: { zones: number[] }) {
  return (
    <span className="flex h-2.5 gap-0.5 overflow-hidden rounded" aria-hidden="true">
      {zones.map((seconds, i) => (seconds > 0 ? <span key={i} style={{ flex: seconds, background: ZONE_META[i].color }} /> : null))}
    </span>
  );
}

/** La leyenda de la barra en una sola fila pequeña: el color y el nombre de cada zona, en su mismo orden; en negrita, `main` (en la que más se ha estado). */
export function ZoneLegend({ main }: { main: number }) {
  return (
    <span className="flex flex-wrap justify-between gap-x-1 gap-y-0.5 whitespace-nowrap text-[10px] leading-tight text-neutral-400" data-testid="zone-legend">
      {ZONE_META.map((z, i) => (
        <span key={z.name} className={`flex items-center gap-[3px] ${i === main ? 'font-bold text-white' : ''}`}>
          <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: z.color }} aria-hidden="true" />
          {z.name}
        </span>
      ))}
    </span>
  );
}

/** Cada zona con su color, nombre, pulsaciones y tiempo; la más alta arriba. */
export function ZoneRows({ record }: { record: WodHeartRecord }) {
  const ranges = zoneRanges(record);
  const longest = Math.max(1, ...record.zones);
  return (
    <div>
      {[4, 3, 2, 1, 0].map((i) => {
        const { from, to } = ranges[i];
        const seconds = record.zones[i] ?? 0;
        return (
          <div key={i} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 border-t border-white/10 py-1.5 text-xs" data-testid="zone-row">
            <span className="text-neutral-200">
              <span className="flex items-center gap-1.5">
                <Dot color={ZONE_META[i].color} />
                {ZONE_META[i].name}
              </span>
              <span className="num block pl-4 text-[11px] text-neutral-500">{from === null ? `hasta ${to}` : to === null ? `${from} o más` : `${from} a ${to}`}</span>
            </span>
            <span>
              <span className="block h-2 rounded-full" style={{ width: `${(seconds / longest) * 100}%`, background: ZONE_META[i].color }} />
            </span>
            <span className="num text-right text-neutral-300">{zoneTime(seconds)}</span>
          </div>
        );
      })}
    </div>
  );
}
