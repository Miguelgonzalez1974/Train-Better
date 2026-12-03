import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { authErrorText, MIN_PASSWORD, newPasswordProblem } from './authText';
import { PasswordField, PRIMARY_BUTTON } from './PasswordField';

/** Poner una contraseña nueva a la cuenta con la sesión abierta: dos veces la misma. Lo usan la llegada desde el correo y «Cuenta y datos». */
export function PasswordForm({ email, submitLabel, onSaved }: { email?: string; submitLabel: string; onSaved: () => void }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const found = newPasswordProblem(password, repeat);
    setProblem(found);
    if (found) return;
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        console.error('updateUser failed', error);
        setProblem(authErrorText(error, 'save'));
        setSaving(false);
        return;
      }
      onSaved();
    } catch (err) {
      console.error('updateUser failed', err);
      setProblem(authErrorText(err, 'save'));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      {/* El correo, oculto, para que el móvil guarde la contraseña junto a la cuenta. */}
      {email && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
      <PasswordField label="Contraseña" value={password} onChange={setPassword} autoComplete="new-password" />
      <PasswordField label="Repítela" value={repeat} onChange={setRepeat} autoComplete="new-password" />
      <p className="text-[11px] text-neutral-500">Mínimo {MIN_PASSWORD} caracteres.</p>
      {problem && (
        <p role="alert" className="text-xs text-bad">
          {problem}
        </p>
      )}
      <button type="submit" disabled={saving} className={PRIMARY_BUTTON}>
        {saving ? 'Guardando…' : submitLabel}
      </button>
    </form>
  );
}
