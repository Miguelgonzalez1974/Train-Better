import { passwordRecovery } from '../../lib/passwordRecovery';
import { toast } from '../../lib/toast';
import { Emblem } from '../shell/Brand';
import { PasswordForm } from './PasswordForm';

/** Lo que sale al llegar desde el correo de «Crear o cambiar contraseña». La sesión ya está abierta: se puede saltar sin quedarse fuera. */
export function NewPassword({ email }: { email?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-bg px-4 py-6">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex flex-col items-center text-center">
          <Emblem className="mb-3 h-44 w-44" />
          <p className="font-display text-lg font-semibold text-white">Tu contraseña nueva</p>
          <p className="mt-1 text-sm text-neutral-400">{email ? `Para ${email}` : 'Llegas aquí desde el correo.'}</p>
        </div>
        <div className="rounded-2xl border border-brand-border bg-brand-surface p-5">
          <PasswordForm
            email={email}
            submitLabel="Guardar y entrar"
            onSaved={() => {
              toast.show('Contraseña guardada.');
              passwordRecovery.done();
            }}
          />
        </div>
        <button type="button" onClick={() => passwordRecovery.done()} className="mx-auto mt-4 block text-xs text-neutral-500 underline decoration-dotted hover:text-neutral-300">
          Ahora no, entrar sin cambiarla
        </button>
      </div>
    </div>
  );
}
