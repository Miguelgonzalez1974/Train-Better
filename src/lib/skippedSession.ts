/**
 * «Hoy no la hago»: el día en que dejaste de lado la sesión de recuperación activa. Solo esconde su minitarjeta del Dashboard de ese día (no marca el
 * día como descanso, no suma ni resta energía). Se guarda en este aparato, no en el perfil: es un gesto de un solo día y no hace falta sincronizarlo.
 */
const KEY = 'train-better:skipped-session';

export function readSkippedSession(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writeSkippedSession(date: string | null): void {
  try {
    if (date === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, date);
  } catch {
    // sin almacenamiento: la tarjeta simplemente vuelve a salir al recargar
  }
}
