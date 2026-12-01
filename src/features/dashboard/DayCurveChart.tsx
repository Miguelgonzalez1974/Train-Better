import { curveAt, type DayCurve } from '../../engine/dayCurve';
import { DAY_DRAIN_FROM, DAY_DRAIN_TO } from '../../engine/energy';

const W = 300;
const H = 120;
const LEFT = 24;
const RIGHT = 16;
const TOP = 12;
const BOTTOM = 20;
const HOURS = [7, 11, 15, 19, 23];

const x = (hour: number) => LEFT + ((hour - DAY_DRAIN_FROM) / (DAY_DRAIN_TO - DAY_DRAIN_FROM)) * (W - LEFT - RIGHT);

/** La curva de la energía del día: baja poco a poco por estar activo y a saltos con cada entreno; punteada, lo que falta por vivir. */
export function DayCurveChart({ curve }: { curve: DayCurve }) {
  const values = curve.points.map((p) => p.energy);
  const high = Math.min(100, Math.ceil((Math.max(...values) + 2) / 10) * 10);
  const low = Math.max(0, Math.floor((Math.min(...values) - 2) / 10) * 10);
  const span = Math.max(20, high - low);
  const y = (energy: number) => TOP + ((low + span - energy) / span) * (H - TOP - BOTTOM);
  const grid = [low, low + span / 2, low + span];
  const path = (points: DayCurve['points']) => points.map((p) => `${x(p.hour).toFixed(1)},${y(p.energy).toFixed(1)}`).join(' ');
  const past = curve.nowHour === null ? curve.points : curve.points.filter((p) => p.hour <= curve.nowHour!);
  const future = curve.nowHour === null ? [] : curve.points.filter((p) => p.hour >= curve.nowHour!);
  const now = curve.nowHour === null ? null : { hour: curve.nowHour, energy: curveAt(curve, curve.nowHour) };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 block w-full" role="img" aria-label="Curva de tu energía a lo largo del día" data-testid="day-curve">
      {grid.map((g) => (
        <g key={g}>
          <line x1={LEFT} x2={W - RIGHT} y1={y(g)} y2={y(g)} className="stroke-white/[0.1]" strokeWidth={0.5} />
          <text x={LEFT - 4} y={y(g) + 3} textAnchor="end" fontSize={9} className="fill-neutral-500">
            {Math.round(g)}
          </text>
        </g>
      ))}
      {HOURS.map((h) => (
        <text key={h} x={x(h)} y={H - 5} textAnchor="middle" fontSize={9} className="fill-neutral-500">
          {h}:00
        </text>
      ))}
      {curve.steps.map((s) => (
        <g key={`${s.label}-${s.hour}`}>
          <line x1={x(s.hour)} x2={x(s.hour)} y1={TOP} y2={H - BOTTOM} stroke="rgb(var(--c-state-mid))" strokeWidth={1} strokeDasharray={s.done ? undefined : '2 3'} opacity={s.done ? 0.5 : 1} />
          <text x={Math.min(x(s.hour) + 3, W - RIGHT - 52)} y={TOP - 2} fontSize={9} fill="rgb(var(--c-state-mid))">
            {s.done ? '' : 'previsto '}−{s.cost}
          </text>
        </g>
      ))}
      <polyline points={path(past)} fill="none" strokeWidth={2} strokeLinejoin="round" style={{ stroke: 'rgb(var(--c-white))' }} />
      {future.length > 1 && <polyline points={path(future)} fill="none" strokeWidth={2} strokeDasharray="4 3" strokeLinejoin="round" style={{ stroke: 'rgb(var(--c-white))' }} opacity={0.6} />}
      {now && <circle cx={x(now.hour)} cy={y(now.energy)} r={4} style={{ fill: 'rgb(var(--c-white))' }} />}
    </svg>
  );
}
