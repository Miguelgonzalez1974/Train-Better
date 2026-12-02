import { HeartPulse } from 'lucide-react';
import type { StrapBlock } from '../../engine/strapDay';

/** «Lo que mide tu pulsera», dentro de la respuesta de Rex sobre la energía: solo informa. */
export function StrapBlockView({ block }: { block: StrapBlock }) {
  return (
    <section className="mt-3 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2.5" aria-label="Lo que mide tu pulsera" data-testid="strap-block">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-100">
        <HeartPulse size={14} strokeWidth={2.25} className="text-brand-orange" aria-hidden="true" />
        Lo que mide tu pulsera
      </p>
      <p className="text-[11px] text-neutral-500">Solo informa: no cambia tu energía.</p>
      <div className="mt-1.5">
        {block.items.map((item) => (
          <div key={item.label} className="flex items-start justify-between gap-3 border-t border-white/10 py-1.5 text-[13px]">
            <span className="min-w-0 text-neutral-200">
              {item.label}
              {item.detail && <span className="block text-[11px] text-neutral-500">{item.detail}</span>}
            </span>
            {item.value && (
              <span className="num shrink-0 text-right font-semibold text-neutral-100">
                {item.value}
                {item.sub && <span className="block text-[11px] font-normal text-neutral-500">{item.sub}</span>}
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">{block.foot}</p>
      {block.note && <p className="mt-1 text-[11px] leading-snug text-neutral-500">{block.note}</p>}
    </section>
  );
}
