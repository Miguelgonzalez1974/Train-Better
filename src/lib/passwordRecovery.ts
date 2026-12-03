/**
 * Quien llega desde el correo de «Crear o cambiar contraseña» entra ya con sesión: esto recuerda que antes hay que pedirle la contraseña
 * nueva. Lo enciende `supabaseClient` al ver el aviso del servicio de cuentas (puede llegar antes de que React esté montado) y lo apaga la
 * pantalla al guardar o saltarlo.
 */
export function createRecoveryFlag() {
  let pending = false;
  const listeners = new Set<() => void>();
  const set = (value: boolean) => {
    if (pending === value) return;
    pending = value;
    listeners.forEach((fn) => fn());
  };
  return {
    start: () => set(true),
    done: () => set(false),
    pending: () => pending,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

export const passwordRecovery = createRecoveryFlag();
