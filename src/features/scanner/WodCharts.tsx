import { Bike, Dumbbell, Layers, PersonStanding, Repeat, type LucideIcon } from 'lucide-react';
import { SCAN_TYPES, scanReading, type ScanDimension, type ScanRow, type ScanVerdict } from '../../engine/wodScan';

/** El color de un tipo dice cómo rindes en él; su tamaño, cuánto lo entrenas. */
const FILL: Record<ScanVerdict, string> = { bien: 'bg-good', objetivo: 'bg-warn', bajas: 'bg-bad', faltan: 'bg-neutral-600' };
const STROKE: Record<ScanVerdict, string> = { bien: 'stroke-good', objetivo: 'stroke-warn', bajas: 'stroke-bad', faltan: 'stroke-neutral-600' };
const BORDER: Record<ScanVerdict, string> = { bien: 'border-good', objetivo: 'border-warn', bajas: 'border-bad', faltan: 'border-neutral-600' };
const SAID: Record<ScanVerdict, string> = { bien: 'rindes bien', objetivo: 'en objetivo', bajas: 'bajas', faltan: 'faltan datos' };

/** Un tipo de la clasificación: lo que ya tienes (`row`) o, si aún no has hecho ninguno, solo su nombre. */
interface Slot {
  id: string;
  short: string;
  label: string;
  row: ScanRow | null;
}

const slotsOf = (dimension: ScanDimension, rows: ScanRow[]): Slot[] =>
  SCAN_TYPES[dimension].map((t) => ({ id: t.id, short: t.short, label: t.label, row: rows.find((r) => r.id === t.id) ?? null }));

/** El nombre y, en otra línea, su rango: «Largo 20'+» → «Largo» y «20'+». */
const split = (short: string): [string, string] => {
  const [first, ...rest] = short.split(' ');
  return [first, rest.join(' ')];
};

function Tap({ slot, onOpen, className, children }: { slot: Slot; onOpen: (id: string) => void; className: string; children: React.ReactNode }) {
  const row = slot.row;
  if (!row) return <div className={`${className} opacity-40`}>{children}</div>;
  return (
    <button type="button" onClick={() => onOpen(row.id)} className={`${className} active:scale-[0.98]`} data-testid={`scan-row-${row.id}`} data-verdict={row.verdict}>
      {children}
      <span className="sr-only">
        {row.share} %: {row.verdict === 'faltan' ? `faltan ${row.missing} WOD con datos` : SAID[row.verdict]}
      </span>
    </button>
  );
}

/** Modalidad: un anillo con el reparto; cada trozo, del color de cómo rindes. A la derecha, cada modalidad con su parte. */
const MODALITY_ICON: Record<string, LucideIcon> = { M: Bike, G: PersonStanding, W: Dumbbell };

function Donut({ rows }: { rows: ScanRow[] }) {
  const total = rows.reduce((s, r) => s + r.count, 0);
  const r = 38;
  const c = 2 * Math.PI * r;
  let at = 0;
  return (
    <svg width="104" height="104" viewBox="0 0 104 104" className="shrink-0" role="img" aria-label={`${total} WOD por modalidad`}>
      <circle cx="52" cy="52" r={r} fill="none" strokeWidth="14" className="stroke-white/[0.06]" />
      {rows.map((row) => {
        const length = (row.count / total) * c;
        const visible = Math.max(length - (rows.length > 1 ? 2 : 0), 1);
        const circle = <circle key={row.id} cx="52" cy="52" r={r} fill="none" strokeWidth="14" strokeDasharray={`${visible} ${c - visible}`} strokeDashoffset={-at} transform="rotate(-90 52 52)" className={STROKE[row.verdict]} />;
        at += length;
        return circle;
      })}
      <text x="52" y="53" textAnchor="middle" className="fill-white text-[20px] font-bold">
        {total}
      </text>
      <text x="52" y="68" textAnchor="middle" className="fill-neutral-400 text-[10px]">
        WOD
      </text>
    </svg>
  );
}

function Modality({ rows, onOpen }: { rows: ScanRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="mt-2.5 flex items-center gap-3.5">
      <Donut rows={rows} />
      <div className="flex min-w-0 flex-1 flex-col">
        {slotsOf('modality', rows)
          .filter((s) => s.row)
          .map((slot) => {
            const Icon = MODALITY_ICON[slot.id] ?? Layers;
            return (
              <Tap key={slot.id} slot={slot} onOpen={onOpen} className="flex min-h-8 items-center gap-2 text-left text-xs text-neutral-300">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${FILL[slot.row!.verdict]}`} aria-hidden="true" />
                <Icon size={14} className="shrink-0 text-neutral-400" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{slot.short}</span>
                <b className="num font-bold text-white">{slot.row!.share} %</b>
              </Tap>
            );
          })}
      </div>
    </div>
  );
}

/** Esquema: una ficha por esquema con su pictograma (1, 2, 3 bloques, la cadena del chipper, las rondas). */
function Pictogram({ id, verdict }: { id: string; verdict: ScanVerdict }) {
  const block = `${FILL[verdict]} rounded-[3px]`;
  if (id === 'varios') return <Repeat size={18} className="text-neutral-300" aria-hidden="true" />;
  const count = id === 'chipper' ? 6 : Number(id);
  const thin = id === 'chipper';
  return (
    <span className="flex items-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`${block} ${thin ? 'h-3 w-[5px]' : count === 1 ? 'h-3.5 w-3.5' : count === 2 ? 'h-3 w-3' : 'h-3 w-2.5'}`} />
      ))}
    </span>
  );
}

function Scheme({ rows, onOpen }: { rows: ScanRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="mt-2.5 grid grid-cols-5 gap-1.5">
      {slotsOf('scheme', rows).map((slot) => {
        const verdict = slot.row?.verdict ?? 'faltan';
        return (
          <Tap key={slot.id} slot={slot} onOpen={onOpen} className={`flex min-w-0 flex-col items-center rounded-xl border-t-[3px] bg-white/[0.05] px-0.5 py-2 ${BORDER[verdict]}`}>
            <span className="flex h-6 items-center">
              <Pictogram id={slot.id} verdict={verdict} />
            </span>
            <span className="num mt-1 text-[15px] font-bold leading-tight text-white">{slot.row ? `${slot.row.share} %` : '—'}</span>
            <span className="mt-0.5 whitespace-nowrap text-[10px] text-neutral-400">{slot.short.replace('4+ en rondas', '4+ rond.')}</span>
          </Tap>
        );
      })}
    </div>
  );
}

/** Duración: columnas, de sprint a largo; la altura es cuánto lo entrenas. */
function Duration({ rows, onOpen }: { rows: ScanRow[]; onOpen: (id: string) => void }) {
  const slots = slotsOf('duration', rows);
  const top = Math.max(1, ...slots.map((s) => s.row?.share ?? 0));
  return (
    <div className="mt-2.5">
      <div className="grid grid-cols-4 gap-2">
        {slots.map((slot) => {
          const [name, range] = split(slot.short);
          const height = slot.row ? Math.max(8, Math.round((100 * slot.row.share) / top)) : 4;
          return (
            <Tap key={slot.id} slot={slot} onOpen={onOpen} className="flex min-w-0 flex-col items-center text-center">
              <span className="num mb-1 text-xs font-semibold text-white">{slot.row ? `${slot.row.share} %` : '—'}</span>
              <span className="flex h-[72px] w-full items-end" aria-hidden="true">
                <span className={`w-full rounded-t-md ${slot.row ? FILL[slot.row.verdict] : 'bg-white/10'}`} style={{ height: `${height}%` }} />
              </span>
              <span className="mt-1 text-[11px] font-medium text-neutral-300">{name}</span>
              <span className="text-[11px] text-neutral-500">{range}</span>
            </Tap>
          );
        })}
      </div>
    </div>
  );
}

/** Repeticiones: una barra por tramo, con su rango. */
function Reps({ rows, onOpen }: { rows: ScanRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="mt-2.5 flex flex-col gap-1">
      {slotsOf('reps', rows).map((slot) => {
        const [name, range] = split(slot.short);
        return (
          <Tap key={slot.id} slot={slot} onOpen={onOpen} className="flex min-h-10 items-center gap-2.5 text-left">
            <span className="w-14 shrink-0 text-xs leading-tight text-neutral-300">
              {name}
              <span className="block text-[11px] text-neutral-500">{range}</span>
            </span>
            <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
              <span className={`block h-full rounded-full ${slot.row ? FILL[slot.row.verdict] : ''}`} style={{ width: `${slot.row?.share ?? 0}%` }} />
            </span>
            <b className="num w-10 shrink-0 text-right text-xs font-bold text-white">{slot.row ? `${slot.row.share} %` : '—'}</b>
          </Tap>
        );
      })}
    </div>
  );
}

/** Carga: discos que crecen de «sin peso» a «pesado». */
const PLATE: Record<string, string> = { sin: 'h-9 w-9', ligero: 'h-12 w-12', pesado: 'h-16 w-16' };

function Load({ rows, onOpen }: { rows: ScanRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="mt-2.5 grid grid-cols-3 items-end gap-2">
      {slotsOf('load', rows).map((slot) => {
        const verdict = slot.row?.verdict ?? 'faltan';
        return (
          <Tap key={slot.id} slot={slot} onOpen={onOpen} className="flex min-h-[5.5rem] flex-col items-center justify-end">
            <span
              className={`num flex items-center justify-center rounded-full text-[13px] font-bold ${PLATE[slot.id] ?? 'h-12 w-12'} ${slot.id === 'sin' ? `border-2 ${BORDER[verdict]} text-white` : `${FILL[verdict]} ${verdict === 'faltan' ? 'text-white' : 'text-black/75'}`}`}
              aria-hidden="true"
            >
              {slot.row ? `${slot.row.share}` : '—'}
            </span>
            <span className="mt-1.5 text-[11px] text-neutral-300">{slot.short}</span>
          </Tap>
        );
      })}
    </div>
  );
}

const TITLE: Record<ScanDimension, string> = { modality: 'Modalidad', scheme: 'Esquema', duration: 'Duración', reps: 'Repeticiones', load: 'Carga' };

/** Una clasificación con su propio dibujo y, arriba a la derecha, la lectura: dónde flojeas o dónde vas bien. */
export function WodChart({ dimension, rows, unknown, onOpen }: { dimension: ScanDimension; rows: ScanRow[]; unknown: number; onOpen: (type: string) => void }) {
  const reading = scanReading(rows);
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label={TITLE[dimension]} data-testid={`scan-bar-${dimension}`}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-bold text-white">{TITLE[dimension]}</span>
        {reading && <span className={`truncate text-[11px] font-semibold ${reading.tone === 'bad' ? 'text-bad' : 'text-good'}`}>{reading.text}</span>}
      </p>
      {rows.length === 0 ? (
        <p className="mt-1.5 text-[11px] text-neutral-500">Sin datos para clasificarlos así.</p>
      ) : dimension === 'modality' ? (
        <Modality rows={rows} onOpen={onOpen} />
      ) : dimension === 'scheme' ? (
        <Scheme rows={rows} onOpen={onOpen} />
      ) : dimension === 'duration' ? (
        <Duration rows={rows} onOpen={onOpen} />
      ) : dimension === 'reps' ? (
        <Reps rows={rows} onOpen={onOpen} />
      ) : (
        <Load rows={rows} onOpen={onOpen} />
      )}
      {unknown > 0 && <p className="mt-1.5 text-[11px] text-neutral-500">{unknown} WOD sin clasificar</p>}
    </section>
  );
}
