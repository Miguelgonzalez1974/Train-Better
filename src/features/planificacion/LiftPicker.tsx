import { useState } from 'react';
import { Search } from 'lucide-react';
import type { WorkSetEntry } from '../../data/athlete/types';
import type { Movement } from '../../data/movements/types';
import { frequentLifts, lastLift, searchLifts } from '../../engine/addedLifts';
import { fmtKgValue } from '../../lib/format';
import { agoText } from '../dashboard/sessionCardModel';

const soft = 'rgba(255,255,255,0.75)';
const accent = '#c8f27a';

/** «¿Qué ejercicio?»: se elige entre los que más haces o buscando, y se ve cuánto moviste la última vez antes de añadirlo. */
export function LiftPicker({ workLog, dateIso, exclude, onPick, onClose }: { workLog: WorkSetEntry[]; dateIso: string; exclude: string[]; onPick: (movement: Movement) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Movement | null>(null);
  const free = (list: Movement[]) => list.filter((m) => !exclude.includes(m.id));
  const searching = query.trim().length > 0;
  const options = free(searching ? searchLifts(query, 10) : frequentLifts(workLog, 7 + exclude.length)).slice(0, searching ? 10 : 7);
  const last = chosen ? lastLift(workLog, chosen.id, dateIso) : null;

  return (
    <div className="absolute inset-0 z-10 flex flex-col text-white" style={{ background: '#1f2a12' }} data-testid="lift-picker">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3 pt-[calc(1.25rem+max(env(safe-area-inset-top),var(--clock-strip-h,0px)))]">
        <h2 className="text-[clamp(1.5rem,8vw,1.9rem)] font-extrabold leading-tight">¿Qué ejercicio?</h2>
        <label className="mt-3 flex items-center gap-2 rounded-2xl px-3.5 py-3" style={{ background: 'rgba(255,255,255,0.1)' }}>
          <Search size={17} aria-hidden style={{ color: soft }} />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setChosen(null);
            }}
            placeholder="Buscar"
            aria-label="Buscar ejercicio"
            className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/50"
          />
        </label>
        <p className="mt-4 text-xs font-semibold" style={{ color: soft }}>{searching ? (options.length > 0 ? 'Encontrados' : 'No hay ninguno con ese nombre') : 'Los que más haces'}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {options.map((m) => {
            const on = chosen?.id === m.id;
            return (
              <button key={m.id} aria-pressed={on} onClick={() => setChosen(m)} className="rounded-full px-4 py-2.5 text-sm font-semibold" style={on ? { background: accent, color: '#14200a' } : { background: 'rgba(255,255,255,0.14)', color: '#fff' }} data-testid={`lift-option-${m.id}`}>
                {m.name}
              </button>
            );
          })}
        </div>
        {chosen && (
          <div className="mt-4 rounded-2xl p-3.5" style={{ background: 'rgba(255,255,255,0.08)' }} data-testid="lift-chosen">
            <p className="text-base font-bold">{chosen.name}</p>
            <p className="text-sm" style={{ color: soft }}>{last ? `Última vez: ${fmtKgValue(last.topKg)} kg · ${agoText(last.date, dateIso)}` : 'Sin registro anterior'}</p>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 px-5 pb-5 pt-1">
        <button onClick={() => chosen && onPick(chosen)} disabled={!chosen} className="flex min-h-16 w-full items-center justify-center rounded-full px-5 text-center text-base font-bold active:scale-[0.98] disabled:opacity-40" style={{ background: '#fff', color: '#000' }} data-testid="lift-add">
          {chosen ? `Añadir ${chosen.name}` : 'Elige un ejercicio'}
        </button>
        <button onClick={onClose} className="self-center py-1 text-sm font-semibold underline decoration-dotted" style={{ color: soft }} data-testid="lift-cancel">
          Cancelar
        </button>
      </div>
    </div>
  );
}
