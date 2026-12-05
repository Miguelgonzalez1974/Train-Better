/**
 * Los chips de una pantalla por apartados («Tu forma», «Mi semana»): en una sola línea también en un móvil, cada uno según su texto.
 * Con `twoRows` (cinco chips no caben en una línea): tres arriba y los demás debajo, a partes iguales.
 */
export function ChipTabs<T extends string>({ items, active, onChange, label, twoRows = false }: { items: { id: T; label: string }[]; active: T; onChange: (id: T) => void; label: string; twoRows?: boolean }) {
  return (
    <div className={twoRows ? 'grid grid-cols-6 gap-1' : 'flex gap-1'} role="tablist" aria-label={label}>
      {items.map((c, i) => (
        <button
          key={c.id}
          type="button"
          role="tab"
          aria-selected={active === c.id}
          onClick={() => onChange(c.id)}
          className={`min-h-9 flex-auto whitespace-nowrap rounded-full border px-1.5 py-1.5 text-[11px] font-semibold transition-colors duration-200 ${twoRows ? (i < 3 ? 'col-span-2' : 'col-span-3') : ''} ${
            active === c.id ? 'border-white bg-white text-brand-bg' : 'border-white/15 text-neutral-400 hover:text-neutral-100'
          }`}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
