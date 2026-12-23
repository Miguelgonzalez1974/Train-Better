export type SessionTab = 'plan' | 'own';

/** Las dos mitades de la pestaña Sesión: lo que manda el coach y lo que haces por tu cuenta. */
export function SessionTabs({ tab, count, onChange }: { tab: SessionTab; count: number; onChange: (tab: SessionTab) => void }) {
  const options: { id: SessionTab; label: string }[] = [
    { id: 'plan', label: 'Plan' },
    { id: 'own', label: count > 0 ? `Por mi cuenta · ${count}` : 'Por mi cuenta' },
  ];
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.06] p-1" role="tablist" aria-label="Qué entrenos ver">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={tab === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-11 rounded-lg text-sm font-semibold transition-colors ${tab === o.id ? 'bg-white text-brand-bg' : 'text-neutral-400 hover:text-white'}`}
          data-testid={`session-tab-${o.id}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
