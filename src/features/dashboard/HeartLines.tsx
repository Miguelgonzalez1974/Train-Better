import { useState } from 'react';
import { ChevronDown, Heart } from 'lucide-react';
import type { WodHeartRecord } from '../../data/athlete/types';
import { coverageOf, dominantZone, heartPoints } from '../../engine/wodHeart';
import { ZONE_META, ZoneBar, ZoneLegend, ZoneRows, zoneTime } from '../shell/HeartZones';

function HeartLine({ record }: { record: WodHeartRecord }) {
  const [open, setOpen] = useState(false);
  const main = dominantZone(record);
  const points = heartPoints(record);
  return (
    <div className="rounded-[10px] bg-white/[0.05]" data-testid="heart-line">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full flex-col gap-1.5 px-3 py-2.5 text-left">
        <span className="flex w-full items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
            <Heart size={14} strokeWidth={2.5} className="text-brand-orange" aria-hidden="true" />
            Pulso del WOD · <span className="num">{zoneTime(record.durationSec)}</span>
          </span>
          <ChevronDown size={15} strokeWidth={2.25} className={`text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </span>
        <span className="num text-xs text-neutral-300">
          {record.avg} media · {record.max} máximo{record.recovery === undefined ? '' : ` · −${record.recovery} en 1 min`}
        </span>
        <ZoneBar zones={record.zones} />
        {!open && (
          <>
            <ZoneLegend />
            <span className="text-xs text-neutral-300">
              Sobre todo <b className="font-semibold text-white">{ZONE_META[main].name.toLowerCase()}</b>: <span className="num">{zoneTime(record.zones[main])}</span>
            </span>
          </>
        )}
      </button>
      {open && (
        <div className="px-3 pb-3">
          <ZoneRows record={record} />
          <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">
            Según tu máximo de {record.maxRef} y reposo de {record.rest}. Señal el {Math.round(coverageOf(record) * 100)} % del tiempo.
          </p>
          <p className="mt-2 rounded-lg bg-white/[0.06] px-2.5 py-2 text-xs leading-snug text-neutral-200">
            {points === null ? 'Poca señal: con este WOD no calculo la energía.' : `Según tu pulso, este WOD restaría ${points} ${points === 1 ? 'punto' : 'puntos'} de energía (en prueba).`}
          </p>
        </div>
      )}
    </div>
  );
}

/** El pulso grabado en los WOD de un día, una línea plegada por cada uno. */
export function HeartLines({ records }: { records: WodHeartRecord[] }) {
  return (
    <>
      {records.map((r) => (
        <HeartLine key={r.startedAt} record={r} />
      ))}
    </>
  );
}
