import { CalendarRange, ChevronRight, Dumbbell, Gauge, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import type { OpenGroups } from './openItems';

type Target = 'macrociclos' | 'programa' | 'rampa' | 'perfil';

/**
 * «Tu plan»: lo que se gestiona, a la vista (antes solo se llegaba desde los atajos de Rex). Cada fila dice cómo está lo suyo y abre su pantalla:
 * macrociclos, programas de fuerza, la rampa de vuelta (solo si hay una) y cómo programa el coach.
 */
export function PlanLinks({ groups, trainingDaysPerWeek, onOpen }: { groups: OpenGroups; trainingDaysPerWeek: number; onOpen: (target: Target) => void }) {
  const macro = groups.fondo.find((i) => i.kind === 'macro') ?? groups.viene.find((i) => i.kind === 'macro');
  const program = groups.fondo.find((i) => i.kind === 'programa') ?? groups.viene.find((i) => i.kind === 'programa');
  const ramp = groups.fondo.find((i) => i.kind === 'rampa');
  const rows: { id: Target; Icon: LucideIcon; label: string; hint: string }[] = [
    { id: 'macrociclos', Icon: CalendarRange, label: 'Macrociclos', hint: macro ? `${macro.title} · ${macro.chip.text.toLowerCase()}` : 'Ninguno activo' },
    { id: 'programa', Icon: Dumbbell, label: 'Programas de fuerza', hint: program ? `${program.title.replace(' · programa de fuerza', '')} · ${program.chip.text.toLowerCase()}` : 'Ninguno activo' },
    ...(ramp ? [{ id: 'rampa' as const, Icon: Gauge, label: 'Rampa de vuelta', hint: ramp.sub }] : []),
    { id: 'perfil', Icon: SlidersHorizontal, label: 'Cómo programa el coach', hint: `${trainingDaysPerWeek} días · reparto, WODs y skills` },
  ];
  return (
    <section className="flex flex-col gap-2.5" aria-label="Tu plan">
      <h2 className="mt-3 px-0.5 text-[17px] font-bold text-white">Tu plan</h2>
      <div className="overflow-hidden rounded-[18px] border border-white/[0.07] bg-white/[0.03]">
        {rows.map((r, i) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onOpen(r.id)}
            data-testid={`plan-${r.id}`}
            className={`flex min-h-14 w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-white/[0.04] ${i > 0 ? 'border-t border-white/[0.05]' : ''}`}
          >
            <r.Icon size={18} strokeWidth={2} className="shrink-0 text-neutral-400" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">{r.label}</span>
              <span className="block truncate text-[11.5px] text-neutral-500">{r.hint}</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-neutral-600" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
