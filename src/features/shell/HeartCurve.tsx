import { useState, useSyncExternalStore, type ReactNode } from 'react';
import type { WodHeartRecord } from '../../data/athlete/types';
import { BACK_MARGIN, CURVE_SEC, curveSegments, hasCurve, readingAt, recoveryMarks, type BackToNormal } from '../../engine/heartRecovery';
import { recordKey, zoneRanges } from '../../engine/wodHeart';
import { wodHeart } from '../../lib/wodHeartRecorder';
import { ZONE_META, zoneTime } from './HeartZones';
import { RecoveryWord, useRecoveryCompare } from './HeartRecovery';

const W = 320;
const RIGHT = 312;
const TOP = 8;
const MINUTE_LINES = [60, 120, CURVE_SEC];

const dropText = (drop: number) => (drop >= 0 ? `−${drop}` : `+${-drop}`);

/**
 * La bajada del pulso tras parar el cronómetro (`WodHeartRecord.after`): la curva hasta donde llegó la medición (donde faltó pulso se corta,
 * no se inventa) y los cuatro tramos: a 1, 2 y 5 minutos y cuándo se vuelve a la normalidad (tu reposo más 20). Al ampliar salen las zonas y
 * los minutos. `compare`: añade cómo va la cifra de 1 minuto frente a tu media. Sin nada que enseñar, no pinta nada.
 */
export function RecoveryCurve({ record, compare = false }: { record: WodHeartRecord; compare?: boolean }) {
  const [big, setBig] = useState(false);
  const measuring = useSyncExternalStore(wodHeart.subscribe, () => wodHeart.snapshot().curveKey, () => null) === recordKey(record);
  const versus = useRecoveryCompare(record);
  if (!hasCurve(record.after)) return null;
  const after = record.after;
  const marks = recoveryMarks(after, record.rest, record.recovery);
  const normal = record.rest + BACK_MARGIN;
  const segments = curveSegments(after);
  const points = segments.flat();
  const last = points[points.length - 1];

  const height = big ? 190 : 90;
  const left = big ? 30 : 6;
  const bottom = height - (big ? 20 : 8);
  const ymin = Math.floor((Math.min(normal, ...points.map((p) => p.bpm)) - 6) / 10) * 10;
  const ymax = Math.ceil((Math.max(normal, ...points.map((p) => p.bpm)) + 4) / 10) * 10;
  const x = (sec: number) => left + (sec / CURVE_SEC) * (RIGHT - left);
  const y = (bpm: number) => bottom - ((Math.min(ymax, Math.max(ymin, bpm)) - ymin) / (ymax - ymin)) * (bottom - TOP);
  const dot = (sec: number, bpm: number, className: string) => <circle cx={x(sec)} cy={y(bpm)} r="4" className={className} />;
  const at = (sec: number) => readingAt(after, sec);

  const missing = measuring ? { value: '…', label: 'midiendo' } : { value: '—', label: 'sin medir' };
  const minuteCell = (drop: number | null) => (drop === null ? missing : { value: dropText(drop), label: 'pulsaciones' });
  const backCell = (back: BackToNormal): { value: string; label: string; small?: boolean } => {
    if (back.kind === 'at') return { value: `${back.atMost ? '≤ ' : ''}${zoneTime(back.sec)}`, label: `a ${normal} ppm` };
    if (back.kind === 'beyond') return { value: 'más de 5:00', label: `para bajar a ${normal}`, small: true };
    if (measuring) return missing;
    return { value: '—', label: back.kind === 'not-yet' ? 'sin llegar' : 'sin medir' };
  };
  const note = measuring
    ? `Midiendo: va por el ${zoneTime(marks.measuredSec)}.`
    : marks.complete
      ? `Normalidad: tu reposo (${record.rest}) más ${BACK_MARGIN}, la línea de puntos.`
      : `Medido hasta el ${zoneTime(marks.measuredSec)}.`;

  return (
    <div data-testid="heart-curve">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block w-full cursor-pointer"
        onClick={() => setBig((v) => !v)}
        role="img"
        aria-label={`Tu pulso después de parar: de ${marks.start} a ${last.bpm} en ${zoneTime(last.sec)}`}
      >
        {zoneRanges(record).map((r, i) => {
          const top = y(r.to === null ? ymax : r.to + 1);
          const floor = y(r.from ?? ymin);
          if (floor - top <= 0.5) return null;
          return (
            <g key={i}>
              <rect x={left} y={top} width={RIGHT - left} height={floor - top} fill={ZONE_META[i].color} fillOpacity={0.14} />
              {big && floor - top >= 13 && (
                <text x={RIGHT - 4} y={top + 11} textAnchor="end" fontSize="10" fill={ZONE_META[i].color}>
                  {ZONE_META[i].name}
                </text>
              )}
            </g>
          );
        })}
        <line x1={left} x2={RIGHT} y1={y(normal)} y2={y(normal)} stroke="#a3a3a3" strokeDasharray="4 4" />
        {MINUTE_LINES.map((sec) => (
          <line key={sec} x1={x(sec)} x2={x(sec)} y1={TOP} y2={bottom} stroke="#a3a3a3" strokeOpacity={0.25} />
        ))}
        {segments.map((segment) =>
          segment.length === 1 ? (
            <circle key={segment[0].sec} cx={x(segment[0].sec)} cy={y(segment[0].bpm)} r="1.8" className="fill-white" />
          ) : (
            <polyline key={segment[0].sec} points={segment.map((p) => `${x(p.sec).toFixed(1)},${y(p.bpm).toFixed(1)}`).join(' ')} fill="none" className="stroke-white" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          ),
        )}
        {at(60) !== null && dot(60, at(60)!, 'fill-warn')}
        {at(120) !== null && dot(120, at(120)!, 'fill-white')}
        {marks.back.kind === 'at' && dot(marks.back.sec, after[marks.back.sec / 5], 'fill-good')}
        {!marks.complete && <circle cx={x(last.sec)} cy={y(last.bpm)} r="5" fill="none" stroke="#fb923c" strokeWidth="2" />}
        {big &&
          [0, 1, 2, 3, 4, 5].map((m) => (
            <text key={m} x={x(m * 60)} y={height - 5} fontSize="10" textAnchor={m === 0 ? 'middle' : m === 5 ? 'end' : 'middle'} fill="#a3a3a3">
              {m === 5 ? '5 min' : m}
            </text>
          ))}
        {big &&
          [marks.start, normal].map((bpm, i) => (
            <text key={i} x={left - 4} y={y(bpm) + 4} fontSize="10" textAnchor="end" fill="#a3a3a3">
              {bpm}
            </text>
          ))}
      </svg>
      <div className="mt-2 grid grid-cols-4 gap-1.5" data-testid="recovery-marks">
        <Cell title="1 min" {...(marks.drop1 === null ? missing : { value: dropText(marks.drop1), label: '' })}>
          {marks.drop1 !== null && <RecoveryWord drop={marks.drop1} />}
        </Cell>
        <Cell title="2 min" {...minuteCell(marks.drop2)} />
        <Cell title="5 min" {...minuteCell(marks.drop5)} />
        <Cell title="Normalidad" {...backCell(marks.back)} />
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">
        {note}
        {compare && versus && ` Al minuto, ${versus}.`}
      </p>
      <button type="button" onClick={() => setBig((v) => !v)} aria-expanded={big} className="mt-1.5 w-full rounded-lg border border-white/10 py-1.5 text-xs font-medium text-neutral-300 hover:bg-white/5">
        {big ? 'Reducir la curva' : 'Ampliar la curva'}
      </button>
    </div>
  );
}

function Cell({ title, value, label, small = false, children }: { title: string; value: string; label: string; small?: boolean; children?: ReactNode }) {
  return (
    <div className="rounded-lg bg-white/5 px-0.5 py-1.5 text-center">
      <span className="block text-[11px] leading-snug text-neutral-500">{title}</span>
      <b className={`num block font-bold leading-snug ${value === '—' ? 'text-neutral-500' : 'text-white'} ${small ? 'text-xs' : 'text-lg'}`}>{value}</b>
      <span className="block text-[11px] leading-snug text-neutral-500">{children || label}</span>
    </div>
  );
}
