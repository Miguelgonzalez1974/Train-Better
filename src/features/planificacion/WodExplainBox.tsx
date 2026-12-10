import { ChevronDown, Timer } from 'lucide-react';
import type { LoadStep, WodExplain } from '../../engine/wodExplain';
import { fmtKgValue } from '../../lib/format';
import type { WodCap } from '../../engine/wodCap';

/**
 * «Cómo se hace» un WOD real, arriba de su tarjeta: la estructura en dos líneas y en español. Si los tramos no se pueden repartir sobre las
 * filas de movimientos (`listSegments`), aquí van escritos uno a uno. Lo que no se sabe traducir sale tal cual, en inglés.
 */
export function WodExplainBox({ explain, listSegments, cap }: { explain: WodExplain; listSegments: boolean; cap?: WodCap | null }) {
  return (
    <div className="mb-3 rounded-2xl bg-white/[0.05] px-3.5 py-3" data-testid="wod-explain">
      <p className="text-[17px] font-extrabold leading-tight text-white">{explain.headline}</p>
      <p className="mt-1 text-[13px] leading-snug text-neutral-300">{explain.summary}</p>
      {cap && <WodCapLine cap={cap} />}
      {listSegments && explain.segments.some((s) => s.time || s.title || s.rest) && (
        <ul className="mt-2 flex flex-col gap-1.5 border-t border-white/10 pt-2 text-[13px] leading-snug text-neutral-300">
          {explain.segments.map((s, i) => (
            <li key={i}>
              <span className="font-bold text-white">{s.rest ? `${s.time ?? ''} descanso`.trim() : (s.time ?? s.title ?? '')}</span>
              {!s.rest && s.bullets.length > 0 && <span>{s.time || s.title ? ': ' : ''}{s.bullets.map((b) => b.text).join(' · ')}</span>}
            </li>
          ))}
        </ul>
      )}
      {explain.extras.map((x) => (
        <p key={x} className="mt-1 text-[13px] leading-snug text-neutral-400">{x}</p>
      ))}
      {explain.untranslated.length > 0 && (
        <p className="mt-1.5 text-xs leading-snug text-neutral-400">
          <span className="font-bold text-neutral-300">Además (en inglés): </span>
          {explain.untranslated.join(' ')}
        </p>
      )}
    </div>
  );
}

/** El tope de tiempo de un WOD por tiempo: el suyo, o el sugerido por la app (que se dice como tal). */
export function WodCapLine({ cap }: { cap: WodCap }) {
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-bold text-white" data-testid="wod-cap">
      <Timer size={13} strokeWidth={2.5} aria-hidden />
      {cap.soft ? 'Tope sugerido' : 'Time cap'}: {Math.round(cap.seconds / 60)} min
    </p>
  );
}

/** El peso de la barra en cada ronda, cuando el WOD lo cambia de una a otra. */
export function WodLoadSteps({ name, loads, steps }: { name: string; loads: { label: string; kg: number }[]; steps: LoadStep[] }) {
  const up = steps[steps.length - 1].lb > steps[0].lb;
  return (
    <div className="mt-3" data-testid="wod-load-steps">
      <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-neutral-400">
        {name} · el peso {up ? 'sube' : 'baja'} cada ronda
      </p>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(loads.length, 5)}, minmax(0, 1fr))` }}>
        {loads.map((l) => (
          <div key={l.label} className="rounded-xl bg-white/[0.05] px-0.5 py-1.5 text-center">
            <p className="text-[11px] leading-tight text-neutral-500">{l.label}</p>
            <p className="num text-base font-bold text-brand-neon">{fmtKgValue(l.kg)}</p>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-neutral-500">En kg, calculados desde tu carga.</p>
    </div>
  );
}

/** El texto del WOD tal como lo publicó la fuente; abierto del todo si la app no ha sabido explicarlo. */
export function WodOriginalText({ original, open = false }: { original: string; open?: boolean }) {
  return (
    <details className="group mt-3 border-t border-white/10 pt-2" open={open} data-testid="wod-original">
      <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-xs font-bold text-neutral-400">
        {open ? 'Cómo se hace (texto original)' : 'Ver texto original'}
        <ChevronDown size={14} className="transition-transform duration-200 group-open:rotate-180" aria-hidden />
      </summary>
      <p className="mt-1 whitespace-pre-line text-[13px] leading-snug text-neutral-300">{original}</p>
      <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">Las libras son las del original; tus kilos son los de la tarjeta.</p>
    </details>
  );
}
