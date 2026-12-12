import { useReducer, useState, useSyncExternalStore } from 'react';
import { ChevronDown, Heart, Trash2 } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { WodHeartRecord } from '../../data/athlete/types';
import { coverageOf, dayHeart, dominantZone, heartClock, heartPoints } from '../../engine/wodHeart';
import { confirmSheet } from '../../lib/confirmSheet';
import { saveWodHeart, wodHeart } from '../../lib/wodHeartRecorder';
import { ZoneBar, ZoneLegend, ZoneRows } from '../shell/HeartZones';
import { RecoveryLine } from '../shell/HeartRecovery';
import { RecoveryCurve } from '../shell/HeartCurve';
import { PartGuard } from '../shell/PartGuard';
import { hasCurve } from '../../engine/heartRecovery';

/** El nombre que se pone a un cronómetro que no es de ninguno de los entrenos del día. */
const OTHER = 'Cronómetro';

function HeartLine({ record, labels, results, onChanged, flat = false }: { record: WodHeartRecord; labels: string[]; results: Record<string, string>; onChanged: () => void; flat?: boolean }) {
  const [open, setOpen] = useState(false);
  const points = heartPoints(record);
  // Los grabados antes de que se guardara el nombre lo toman del entreno del día, si solo hubo uno.
  const label = record.label ?? (labels.length === 1 ? labels[0] : undefined);
  // Si el entreno tiene resultado anotado, la fila lo enseña («60 reps Rx»); si no, la hora a la que empezó la grabación.
  const result = (label ? results[label] : undefined) ?? (record.origin ? results[record.origin] : undefined);
  const clock = heartClock(record.startedAt);
  const options = [...new Set([...(record.origin ? [record.origin] : []), ...(label && label !== OTHER ? [label] : []), ...labels])];
  const minutes = Math.max(1, Math.round(record.durationSec / 60));

  const rename = (name: string) => {
    saveWodHeart({ ...record, label: name, origin: record.origin ?? record.label, updatedAt: Date.now() });
    onChanged();
  };
  const remove = async () => {
    if (!(await confirmSheet({ title: '¿Borrar este registro de pulso?', body: 'Solo quita el pulso de ese entreno: tu sesión anotada no cambia.', confirmLabel: 'Borrar registro', danger: true }))) return;
    saveWodHeart({ ...record, deleted: true, updatedAt: Date.now() });
    onChanged();
  };
  const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${on ? 'border-brand-gold bg-brand-gold/10 text-white' : 'border-white/15 text-neutral-300 hover:bg-white/5'}`;

  return (
    <div className={flat ? '' : 'rounded-[10px] bg-white/[0.05]'} data-testid="heart-line">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`flex w-full flex-col gap-1.5 text-left ${flat ? 'px-0.5' : 'px-3 py-2.5'}`}>
        <span className="flex w-full items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-white">
            <Heart size={14} strokeWidth={2.5} className="shrink-0 text-brand-orange" aria-hidden="true" />
            <span className="truncate" data-testid="heart-title">
              {flat ? 'Pulso' : label ?? 'Pulso del WOD'}
            </span>
            {result ? (
              <span className="num shrink-0 font-bold text-brand-gold" data-testid="heart-result">· {result}</span>
            ) : (
              clock && <span className="num shrink-0 font-normal text-neutral-400">· a las {clock}</span>
            )}
          </span>
          <ChevronDown size={15} strokeWidth={2.25} className={`shrink-0 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </span>
        <span className="num text-xs text-neutral-300">
          {minutes} min · {record.avg} media · {record.max} máx.
        </span>
        {record.recovery !== undefined && !hasCurve(record.after) && (
          <span className="text-xs text-neutral-300">
            <RecoveryLine record={record} />
          </span>
        )}
        <ZoneBar zones={record.zones} />
        {!open && <ZoneLegend main={dominantZone(record)} />}
      </button>
      {/* La bajada tras parar, siempre a la vista; fuera del botón de la línea, que tiene los suyos. */}
      {hasCurve(record.after) && (
        <div className={flat ? 'px-0.5 pt-1.5' : 'px-3 pb-2.5'}>
          <PartGuard name="la curva de recuperación" fallback={null}>
            <RecoveryCurve record={record} compare />
          </PartGuard>
        </div>
      )}
      {open && (
        <div className={flat ? 'px-0.5 pt-2' : 'px-3 pb-3'}>
          <ZoneRows record={record} />
          {record.recovery !== undefined && (
            <p className="mt-2 text-[11px] leading-snug text-neutral-500">Recuperación: pulsaciones que baja tu corazón en el minuto después de parar. Más bajada, mejor recuperas.</p>
          )}
          <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">
            Según tu máximo de {record.maxRef} y reposo de {record.rest}. Señal el {Math.round(coverageOf(record) * 100)} % del tiempo.
          </p>
          <p className="mt-2 rounded-lg bg-white/[0.06] px-2.5 py-2 text-xs leading-snug text-neutral-200">
            {points === null ? 'Poca señal: con este WOD no calculo la energía.' : `Según tu pulso, este WOD restaría ${points} ${points === 1 ? 'punto' : 'puntos'} de energía (en prueba).`}
          </p>
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <p className="text-[11px] text-neutral-500">¿De qué entreno es?</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="De qué entreno es el pulso">
              {options.map((name) => (
                <button key={name} type="button" aria-pressed={label === name} onClick={() => rename(name)} className={chip(label === name)}>
                  {name}
                </button>
              ))}
              <button type="button" aria-pressed={label === OTHER} onClick={() => rename(OTHER)} className={chip(label === OTHER)}>
                Otro
              </button>
            </div>
            <button type="button" onClick={() => void remove()} className="mt-3 flex items-center gap-1.5 py-1 text-xs font-semibold text-bad hover:underline" data-testid="heart-delete">
              <Trash2 size={13} strokeWidth={2.25} aria-hidden="true" />
              Borrar este registro
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** El pulso grabado en los WOD de un día, una línea plegada por cada uno. `labels`: los entrenos de ese día, para ponerles nombre. */
export function HeartLines({ dayIso, labels, results = {}, only, skip, flat = false }: { dayIso: string; labels: string[]; results?: Record<string, string>; /** Solo los pulsos con estos inicios (`startedAt`): los de un entreno, para colgarlos de su minitarjeta. */ only?: number[]; /** Todos menos estos: los que no son de ningún entreno. */ skip?: Set<number>; /** Sin caja propia, para ir dentro de una minitarjeta. */ flat?: boolean }) {
  // Se lee del perfil guardado cada vez: así un cambio o un borrado se ve al momento.
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  // Y mientras se mide la curva, cada vez que se guarda un trozo más.
  useSyncExternalStore(wodHeart.subscribe, wodHeart.snapshot, wodHeart.snapshot);
  const records = dayHeart(athleteRepository.getProfile().wodHeartLog, dayIso).filter((r) => (only ? only.includes(r.startedAt) : skip ? !skip.has(r.startedAt) : true));
  return (
    <>
      {records.map((r) => (
        <HeartLine key={r.startedAt} record={r} labels={labels} results={results} onChanged={refresh} flat={flat} />
      ))}
    </>
  );
}
