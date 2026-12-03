import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { passwordRecovery } from './passwordRecovery';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  console.warn('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY no configuradas — la app funciona solo en local, sin sincronizar.');
}

/** Si el enlace del correo venía caducado o ya usado. Se mira antes de crear el cliente, que limpia la dirección. */
export const openedWithExpiredLink = typeof window !== 'undefined' && window.location.hash.includes('error_code=otp_expired');

export const supabase: SupabaseClient | null = isSupabaseConfigured ? createClient(url, anonKey) : null;

// Se escucha aquí, nada más crear el cliente: el aviso de «viene a cambiar la contraseña» puede salir antes de que React esté montado.
supabase?.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') passwordRecovery.start();
  if (event === 'SIGNED_OUT') passwordRecovery.done();
});
