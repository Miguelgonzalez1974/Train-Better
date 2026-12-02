import type { WodHeartRecord } from '../../data/athlete/types';
import { CURVE_SEC, SLOT_SEC, curveFigures, isFullCurve, smoothCurve } from '../../engine/heartRecovery';
import { zoneRanges } from '../../engine/wodHeart';
import { ZONE_META, zoneTime } from './HeartZones';

const W = 320;
const H = 150;
const LEFT = 8;
const RIGHT = 8;
const TOP = 16;
const BOTTOM = 126;
const MINUTE_MARKS = [0, 1, 2, 3, 4, 5];

/**
 * La curva de bajada del pulso en los 5 minutos siguientes a parar el cronómetro (`WodHeartRecord.after`): las cinco zonas de fondo, la línea de tu
 * reposo (y 20 por encima), el minuto 1 y, si llega, el momento de volver a 20 de tu reposo. Solo se dibuja si la medición salió entera: si no,
 * no sale nada. `figures`: añade debajo lo que baja a 1 y 2 minutos y cuánto tarda en volver.
 */
export function HeartCurve({ record, figures = true }: { record: WodHeartRecord; figures?: boolean }) {
  if (!isFullCurve(record.after)) return null;
  const line = smoothCurve(record.after);
  const f = curveFigures(record.after, record.rest);
  const ymin = Math.floor((Math.min(record.rest, ...line) - 6) / 10) * 10;
  const ymax = Math.ceil((Math.max(...line) + 4) / 10) * 10;
  const x = (sec: number) => LEFT + (sec / CURVE_SEC) * (W - LEFT - RIGHT);
  const y = (bpm: number) => BOTTOM - ((Math.min(ymax, Math.max(ymin, bpm)) - ymin) / (ymax - ymin)) * (BOTTOM - TOP);
  const ranges = zoneRanges(record);
  const points = line.map((bpm, i) => `${x(i * SLOT_SEC).toFixed(1)},${y(bpm).toFixed(1)}`).join(' ');
  const oneMin = line[60 / SLOT_SEC];
  const drop1 = record.recovery ?? f.drop1;

  return (
    <div data-testid="heart-curve">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Tu pulso en los 5 minutos después de parar: de ${f.start} a ${f.end}, ${drop1} menos al minuto`}>
        {ranges.map((r, i) => {
          const top = y(r.to === null ? ymax : r.to + 1);
          const bottom = y(r.from ?? ymin);
          return bottom - top > 0.5 ? <rect key={i} x={LEFT} y={top} width={W - LEFT - RIGHT} height={bottom - top} fill={ZONE_META[i].color} fillOpacity={0.14} /> : null;
        })}
        <line x1={LEFT} x2={W - RIGHT} y1={y(record.rest)} y2={y(record.rest)} stroke="#a3a3a3" strokeDasharray="4 4" />
        <text x={LEFT + 3} y={y(record.rest) - 4} fontSize="10" fill="#a3a3a3">
          tu reposo {record.rest}
        </text>
        <line x1={LEFT} x2={W - RIGHT} y1={y(record.rest + 20)} y2={y(record.rest + 20)} stroke="#a3a3a3" strokeOpacity={0.6} strokeDasharray="1 4" />
        <line x1={x(60)} x2={x(60)} y1={TOP} y2={BOTTOM} stroke="#ffffff" strokeOpacity={0.4} strokeDasharray="3 3" />
        <polyline points={points} fill="none" stroke="#378ADD" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(0)} cy={y(line[0])} r="4" fill="#378ADD" stroke="#171717" strokeWidth="2" />
        <circle cx={x(60)} cy={y(oneMin)} r="4.5" fill="#378ADD" stroke="#171717" strokeWidth="2" />
        <text x={x(60) + 6} y={Math.max(TOP + 8, y(oneMin) - 8)} fontSize="11" fontWeight="600" fill="#f5f5f5">
          1 min · {oneMin}
        </text>
        {f.backSec !== null && (
          <>
            <circle cx={x(f.backSec)} cy={y(line[f.backSec / SLOT_SEC])} r="4.5" fill="#1D9E75" stroke="#171717" strokeWidth="2" />
            <text x={Math.min(x(f.backSec), W - RIGHT - 14)} y={y(line[f.backSec / SLOT_SEC]) - 9} fontSize="11" fontWeight="600" textAnchor="middle" fill="#f5f5f5">
              {zoneTime(f.backSec)}
            </text>
          </>
        )}
        {MINUTE_MARKS.map((m) => (
          <text key={m} x={x(m * 60)} y={H - 6} fontSize="10" textAnchor={m === 0 ? 'start' : m === 5 ? 'end' : 'middle'} fill="#a3a3a3">
            {m === 5 ? '5 min' : m}
          </text>
        ))}
      </svg>
      {figures && (
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <CurveFigure value={`−${drop1}`} label="a 1 min" />
          <CurveFigure value={`−${f.drop2}`} label="a 2 min" />
          <CurveFigure value={f.backSec === null ? 'más de 5:00' : zoneTime(f.backSec)} label="hasta 20 de tu reposo" small={f.backSec === null} />
        </div>
      )}
    </div>
  );
}

function CurveFigure({ value, label, small = false }: { value: string; label: string; small?: boolean }) {
  return (
    <div className="rounded-lg bg-white/5 px-1 py-2 text-center">
      <b className={`num block font-bold leading-tight text-white ${small ? 'text-sm' : 'text-lg'}`}>{value}</b>
      <span className="text-[11px] leading-tight text-neutral-500">{label}</span>
    </div>
  );
}
