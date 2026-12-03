/** Lo que dicen las pantallas de acceso: qué falla en una contraseña nueva y qué hacer ante cada error del servicio de cuentas. Puro. */

export const MIN_PASSWORD = 8;

export function newPasswordProblem(password: string, repeat: string): string | null {
  if (password.length < MIN_PASSWORD) return `Pon al menos ${MIN_PASSWORD} caracteres.`;
  if (password !== repeat) return 'Las dos contraseñas no coinciden.';
  return null;
}

export type AuthAction = 'sign-in' | 'link' | 'reset' | 'save';

export interface AuthFailure {
  code?: string;
  status?: number;
  name?: string;
  message?: string;
}

const FALLBACK: Record<AuthAction, string> = {
  'sign-in': 'No se ha podido entrar. Prueba otra vez o usa «Enviarme un enlace».',
  link: 'No se pudo enviar el enlace. Inténtalo de nuevo en unos segundos.',
  reset: 'No se pudo enviar el correo. Inténtalo de nuevo en unos segundos.',
  save: 'No se pudo guardar la contraseña. Inténtalo de nuevo.',
};

export function authErrorText(error: unknown, action: AuthAction): string {
  const { code, status, name, message = '' } = (error ?? {}) as AuthFailure;
  if (name === 'AuthRetryableFetchError' || /failed to fetch|network/i.test(message)) return 'No hay conexión. Revisa la red y vuelve a probar.';
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.';
  if (code === 'email_provider_disabled' || /logins are disabled/i.test(message)) return 'Entrar con contraseña no está activado en el servicio de cuentas. Usa «Enviarme un enlace».';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return 'Correo o contraseña incorrectos. Si aún no tienes contraseña, toca «Crear o cambiar contraseña».';
  if (code === 'email_not_confirmed') return 'Ese correo aún no está confirmado. Entra una vez con «Enviarme un enlace».';
  if (code === 'weak_password') return 'Esa contraseña es demasiado débil. Prueba una más larga y menos común.';
  if (code === 'same_password') return 'Esa ya es tu contraseña. Pon una distinta o sigue usándola.';
  if (code === 'reauthentication_needed') return 'Por seguridad hay que confirmarlo por correo: cierra sesión y toca «Crear o cambiar contraseña».';
  return FALLBACK[action];
}
