const SHORT_DATE = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
export const shortDate = (iso: string) => SHORT_DATE.format(new Date(`${iso}T12:00:00`)).replace('.', '');

export function Choice<T extends string>({ items, active, onChange, label }: { items: { id: T; label: string }[]; active: T; onChange: (id: T) => void; label: string }) {
  return (
    <div className="flex gap-0.5 rounded-full bg-white/[0.06] p-0.5" role="radiogroup" aria-label={label}>
      {items.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={active === c.id}
          onClick={() => onChange(c.id)}
          className={`min-h-8 flex-auto whitespace-nowrap rounded-full px-1.5 text-[11px] font-semibold transition-colors ${active === c.id ? 'bg-white/15 text-white' : 'text-neutral-400 hover:text-neutral-100'}`}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

export function Counter({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-0 text-center">
      <p className="num text-xl font-bold leading-tight text-white">{value}</p>
      <p className="mt-0.5 text-[11px] text-neutral-500">{label}</p>
    </div>
  );
}

export const Square = ({ className }: { className: string }) => <span className={`inline-block h-[9px] w-[9px] shrink-0 rounded-[3px] ${className}`} aria-hidden="true" />;
