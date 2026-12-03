import { useRef, useState } from 'react';
import { openedWithExpiredLink, supabase } from '../../lib/supabaseClient';
import { Emblem } from '../shell/Brand';
import { authErrorText, type AuthAction } from './authText';
import { FIELD_CLASS, PasswordField, PRIMARY_BUTTON } from './PasswordField';

type Notice = { tone: 'ok' | 'bad'; text: string };

/** Entrar: con correo y contraseña, o pidiendo un enlace al correo (que además crea la cuenta si no existe). */
export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<AuthAction | null>(null);
  const [notice, setNotice] = useState<Notice | null>(
    openedWithExpiredLink ? { tone: 'bad', text: 'Ese enlace ya no vale (caducado o usado). Pide otro aquí abajo.' } : null,
  );
  const emailRef = useRef<HTMLInputElement>(null);

  /** El correo, si está bien escrito; si no, lo pide. */
  function validEmail(): string | null {
    const value = email.trim();
    if (value && emailRef.current?.checkValidity()) return value;
    setNotice({ tone: 'bad', text: 'Escribe tu correo arriba.' });
    emailRef.current?.focus();
    return null;
  }

  async function run(action: AuthAction, call: () => Promise<{ error: unknown }>, done?: string) {
    setBusy(action);
    setNotice(null);
    try {
      const { error } = await call();
      if (error) {
        console.error(`${action} failed`, error);
        setNotice({ tone: 'bad', text: authErrorText(error, action) });
      } else if (done) {
        setNotice({ tone: 'ok', text: done });
      }
    } catch (err) {
      console.error(`${action} failed`, err);
      setNotice({ tone: 'bad', text: authErrorText(err, action) });
    }
    setBusy(null);
  }

  function signIn(e: React.FormEvent) {
    e.preventDefault();
    const address = validEmail();
    if (!address || !supabase) return;
    if (!password) {
      setNotice({ tone: 'bad', text: 'Escribe tu contraseña, o toca «Enviarme un enlace».' });
      return;
    }
    const auth = supabase.auth;
    void run('sign-in', () => auth.signInWithPassword({ email: address, password }));
  }

  function sendLink() {
    const address = validEmail();
    if (!address || !supabase) return;
    const auth = supabase.auth;
    void run(
      'link',
      () => auth.signInWithOtp({ email: address, options: { emailRedirectTo: window.location.origin } }),
      `Te enviamos un enlace a ${address}. Ábrelo desde este mismo dispositivo para entrar.`,
    );
  }

  function resetPassword() {
    const address = validEmail();
    if (!address || !supabase) return;
    const auth = supabase.auth;
    void run(
      'reset',
      () => auth.resetPasswordForEmail(address, { redirectTo: window.location.origin }),
      `Si ${address} tiene cuenta, le llega un correo para poner la contraseña. Para una cuenta nueva, usa «Enviarme un enlace».`,
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-bg px-4 py-6">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex flex-col items-center text-center">
          <Emblem className="mb-2 h-64 w-64 max-w-full" />
          <p className="text-sm text-neutral-400">Tu entrenador de fuerza y CrossFit, día a día.</p>
        </div>

        <div className="rounded-2xl border border-brand-border bg-brand-surface p-5">
          <form onSubmit={signIn} noValidate className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs text-neutral-400">
              Correo
              <input
                ref={emailRef}
                type="email"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className={FIELD_CLASS}
              />
            </label>
            <PasswordField label="Contraseña" value={password} onChange={setPassword} autoComplete="current-password" />
            <button type="submit" disabled={busy !== null} className={PRIMARY_BUTTON}>
              {busy === 'sign-in' ? 'Entrando…' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={sendLink}
              disabled={busy !== null}
              className="rounded-lg border border-brand-border px-4 py-2 text-sm text-neutral-200 transition-colors duration-200 hover:border-brand-gold disabled:opacity-60"
            >
              {busy === 'link' ? 'Enviando…' : 'Enviarme un enlace'}
            </button>
            {notice && (
              <p role="status" className={`text-xs ${notice.tone === 'ok' ? 'text-neutral-300' : 'text-bad'}`}>
                {notice.text}
              </p>
            )}
          </form>
        </div>

        <button
          type="button"
          onClick={resetPassword}
          disabled={busy !== null}
          className="mx-auto mt-4 block text-xs text-neutral-400 underline decoration-dotted hover:text-neutral-200 disabled:opacity-60"
        >
          {busy === 'reset' ? 'Enviando…' : 'Crear o cambiar contraseña'}
        </button>
      </div>
    </div>
  );
}
