import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export const FIELD_CLASS = 'w-full rounded-lg border border-brand-border bg-brand-bg px-3 py-2 text-sm text-white focus:border-brand-gold focus:outline-none';
export const PRIMARY_BUTTON =
  'rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-black shadow-md shadow-brand-orange/20 transition-all duration-200 hover:bg-brand-orange-dark disabled:opacity-60';

/** Un campo de contraseña con su ojo para verla. `autoComplete` deja que el móvil la guarde y la rellene. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
}) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <label className="flex flex-col gap-1 text-xs text-neutral-400">
      {label}
      <span className="relative block">
        <input
          type={visible ? 'text' : 'password'}
          name={autoComplete}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${FIELD_CLASS} pr-10`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Ver contraseña'}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-neutral-500 hover:text-neutral-200"
        >
          <Icon size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </span>
    </label>
  );
}
