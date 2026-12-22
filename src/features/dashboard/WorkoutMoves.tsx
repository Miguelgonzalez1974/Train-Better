import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { WorkoutMove } from '../../data/athlete/types';
import { searchMovements } from '../../engine/workoutMoves';

const num = 'num w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-center text-sm font-semibold text-white';

/** Un número de un movimiento (series, reps o kilos): se puede borrar del todo mientras se escribe. */
function Num({ label, value, onChange, step, ariaLabel }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void; step?: number; ariaLabel: string }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-[10px] text-neutral-500">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step ?? 1}
        value={value ?? ''}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
        className={num}
      />
      {label}
    </label>
  );
}

/**
 * Los movimientos de un entreno que se añade a mano: una fila por movimiento con series, reps y kilos, y un buscador para añadir más (del catálogo o
 * escrito por ti). Las filas pueden quedar a medias mientras se escribe; `cleanMove` las deja bien al guardar.
 */
export function WorkoutMoves({ moves, onChange }: { moves: WorkoutMove[]; onChange: (moves: WorkoutMove[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const hits = useMemo(() => searchMovements(query), [query]);
  const typed = query.replace(/\s+/g, ' ').trim();

  const add = (m: { movementId?: string; name: string }) => {
    const last = moves[moves.length - 1];
    onChange([...moves, { ...m, sets: last?.sets ?? 3, reps: last?.reps ?? 10 }]);
    setQuery('');
    setAdding(false);
  };
  const patch = (i: number, p: Partial<WorkoutMove>) => onChange(moves.map((m, j) => (j === i ? { ...m, ...p } : m)));

  return (
    <div className="flex flex-col gap-2" data-testid="workout-moves">
      <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Movimientos (opcional)</span>
      {moves.map((m, i) => (
        <div key={i} className="rounded-xl bg-white/[0.05] p-2.5" data-testid="workout-move">
          <div className="mb-2 flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">{m.name}</p>
            <button type="button" aria-label={`Quitar ${m.name}`} onClick={() => onChange(moves.filter((_, j) => j !== i))} className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-white/10">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <div className="flex gap-2">
            <Num label="series" ariaLabel={`Series de ${m.name}`} value={m.sets} onChange={(n) => patch(i, { sets: n ?? 0 })} />
            <Num label="reps" ariaLabel={`Reps de ${m.name}`} value={m.reps} onChange={(n) => patch(i, { reps: n ?? 0 })} />
            <Num label="kg" ariaLabel={`Kilos de ${m.name}`} value={m.kg} step={2.5} onChange={(n) => patch(i, { kg: n })} />
          </div>
        </div>
      ))}
      {adding ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5">
            <Search size={14} className="shrink-0 text-neutral-500" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca un movimiento o escríbelo"
              aria-label="Buscar movimiento"
              maxLength={60}
              className="w-full bg-transparent py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none"
            />
            <button type="button" aria-label="Cancelar" onClick={() => { setAdding(false); setQuery(''); }} className="text-neutral-400">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          {typed && (
            <ul className="mt-1.5 flex flex-col" data-testid="workout-move-hits">
              {hits.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => add({ movementId: h.id, name: h.name })} className="w-full rounded-lg px-2.5 py-2.5 text-left text-sm text-neutral-100 hover:bg-white/[0.06]">
                    {h.name}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => add({ name: typed })} className="w-full rounded-lg px-2.5 py-2.5 text-left text-sm text-neutral-400 hover:bg-white/[0.06]" data-testid="workout-move-own">
                  Usar «{typed}»
                </button>
              </li>
            </ul>
          )}
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 py-2.5 text-xs font-semibold text-neutral-300 hover:bg-white/5" data-testid="workout-move-add">
          <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
          Añadir movimiento
        </button>
      )}
    </div>
  );
}
