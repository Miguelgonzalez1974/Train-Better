import { useMemo, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import type { MoveSet, WorkoutMove } from '../../data/athlete/types';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { editRow, lastMoveRows, MAX_MOVE_SETS, rowsOf, searchMovements, withRows } from '../../engine/workoutMoves';

const stepBtn = 'flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-neutral-200 hover:bg-white/10';
const kgLabel = (kg: number | undefined) => (kg ? String(kg).replace('.', ',') : '–');

/** Un número con − y +; los kilos además se pueden escribir. */
function Stepper({ value, onChange, step, min, max, unit, ariaLabel }: { value: number | undefined; onChange: (n: number | null) => void; step: number; min: number; max: number; unit: string; ariaLabel: string }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 10) / 10));
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between rounded-full bg-white/[0.06] px-1">
      <button type="button" aria-label={`Menos ${ariaLabel}`} onClick={() => { const next = clamp((value ?? 0) - step); onChange(next > 0 ? next : null); }} className={stepBtn}>
        <Minus size={15} aria-hidden="true" />
      </button>
      <label className="flex min-w-0 items-baseline gap-0.5 text-[11px] text-neutral-400">
        <input
          type="number"
          inputMode="decimal"
          value={value ?? ''}
          placeholder="–"
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value === '' ? null : clamp(Number(e.target.value)))}
          className="num w-9 min-w-0 bg-transparent text-right text-base font-semibold text-white [appearance:textfield] placeholder:text-neutral-500 focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        {unit}
      </label>
      <button type="button" aria-label={`Más ${ariaLabel}`} onClick={() => onChange(clamp((value ?? 0) + step))} className={stepBtn}>
        <Plus size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Un movimiento y sus series: un cuadro por serie (kilos y repeticiones); al tocar uno se cambian abajo. */
function MoveCard({ move, last, todayIso, onChange, onRemove }: { move: WorkoutMove; last: { date: string; rows: MoveSet[] } | null; todayIso: string; onChange: (m: WorkoutMove) => void; onRemove: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const rows = rowsOf(move);
  const current = selected === null ? undefined : rows[selected];
  const set = (next: MoveSet[]) => onChange(withRows(move, next));
  return (
    <div className="rounded-xl bg-white/[0.05] p-2.5" data-testid="workout-move">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">{move.name}</p>
        <span className="num text-[11px] text-neutral-400">{rows.length === 1 ? '1 serie' : `${rows.length} series`}</span>
        <button type="button" aria-label={`Quitar ${move.name}`} onClick={onRemove} className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-white/10">
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      {last && last.date !== todayIso && (
        <p className="num mb-1 text-[11px] text-neutral-500">
          Última vez ({new Date(`${last.date}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' })}): {last.rows.map((r) => kgLabel(r.kg)).join(' · ')} kg
        </p>
      )}
      <div className="grid grid-cols-5 gap-1.5">
        {rows.map((r, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={selected === i}
            aria-label={`Serie ${i + 1} de ${move.name}: ${r.kg ? `${kgLabel(r.kg)} kilos` : 'sin peso'}, ${r.reps} repeticiones`}
            onClick={() => setSelected(selected === i ? null : i)}
            className={`min-w-0 rounded-xl border py-1.5 text-center ${selected === i ? 'border-warn bg-warn/10' : 'border-transparent bg-white/[0.07]'}`}
            data-testid="move-set"
          >
            <span className="num block text-lg font-semibold leading-tight text-white">{kgLabel(r.kg)}</span>
            <span className="num block text-[11px] text-neutral-400">{r.reps} rep</span>
          </button>
        ))}
        {rows.length < MAX_MOVE_SETS && (
          <button type="button" aria-label={`Añadir una serie de ${move.name}`} onClick={() => set([...rows, { ...rows[rows.length - 1] }])} className="flex min-h-[3.25rem] items-center justify-center rounded-xl border border-dashed border-white/25 text-neutral-400 hover:bg-white/5" data-testid="move-add-set">
            <Plus size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {current && selected !== null && (
        <div className="mt-2.5" data-testid="move-set-editor">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-neutral-400">
            <span>Serie {selected + 1}</span>
            {rows.length > 1 && (
              <button type="button" onClick={() => { set(rows.filter((_, i) => i !== selected)); setSelected(null); }} className="py-1 font-semibold text-bad underline underline-offset-4">
                Quitar serie
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <Stepper value={current.kg} step={2.5} min={0} max={500} unit="kg" ariaLabel={`kilos de la serie ${selected + 1}`} onChange={(kg) => set(editRow(rows, selected, { kg }))} />
            <Stepper value={current.reps} step={1} min={1} max={999} unit="rep" ariaLabel={`repeticiones de la serie ${selected + 1}`} onChange={(reps) => set(editRow(rows, selected, { reps: reps ?? 1 }))} />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Los movimientos de un entreno anotado a mano («Añadir entreno» y «No voy a hacerla»): una tarjeta por movimiento con sus series y kilos, y un
 * buscador para añadir más (del catálogo, accesorios incluidos, o escrito por ti). Al añadir uno salen las series de la última vez que lo hiciste.
 */
export function WorkoutMoves({ moves, onChange, dateIso, editingId }: { moves: WorkoutMove[]; onChange: (moves: WorkoutMove[]) => void; dateIso: string; editingId?: string }) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [profile] = useState(() => athleteRepository.getProfile());
  const hits = useMemo(() => searchMovements(query), [query]);
  const typed = query.replace(/\s+/g, ' ').trim();
  const lastOf = (m: { movementId?: string; name: string }) => lastMoveRows(profile, m, dateIso, editingId);

  const add = (m: { movementId?: string; name: string }) => {
    const rows = lastOf(m)?.rows ?? Array.from({ length: 3 }, () => ({ reps: 10 }));
    onChange([...moves, withRows({ ...m, sets: rows.length, reps: rows[0].reps }, rows.map((r) => ({ ...r })))]);
    setQuery('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-2" data-testid="workout-moves">
      <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Movimientos (opcional)</span>
      {moves.map((m, i) => (
        <MoveCard
          key={`${m.movementId ?? m.name}-${i}`}
          move={m}
          last={lastOf(m)}
          todayIso={dateIso}
          onChange={(next) => onChange(moves.map((x, j) => (j === i ? next : x)))}
          onRemove={() => onChange(moves.filter((_, j) => j !== i))}
        />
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
