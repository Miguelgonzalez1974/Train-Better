/**
 * Lo que RexLab le deja dicho a la pantalla a la que te lleva: «abre la conversación de la molestia», «abre el asistente de Objetivos». La
 * pantalla de destino lo recoge una sola vez al montarse. Caduca a los dos minutos, para que algo que no llegó a abrirse no salte días
 * después. Vive en memoria: una recarga lo borra, y está bien.
 */
export type HandoffKey = 'support-start' | 'plan-act' | 'objetivos-asistente' | 'analisis-tab' | 'dash-act' | 'nutri-act' | 'clock-other';
// El valor de 'clock-other': el nombre de lo que se va a cronometrar (Sesión abre el crono en «otra cosa» con ese nombre).
// El valor de 'nutri-act': 'scan' (Nutrición abre el escáner de códigos de barras) 'comida' (Nutrición enfoca la caja «He comido…») o 'dia:yyyy-mm-dd' (Nutrición se abre mirando ese día pasado).
// El valor de 'plan-act': 'cerrar' o 'anotar' (el mazo de tarjetas para anotar la sesión), 'otra-cosa' (el registro de otra cosa), 'corregir' u 'otro-wod'. (Otros días ya no se abren en la pestaña Sesión: viven en la tira de la semana del Dashboard.)
// El valor de 'dash-act': 'resumen' (el Dashboard abre la pantalla del entreno de hoy), 'semana' (abre la revisión de la semana con Rex), 'historial' / 'constancia' / 'volumen' (abre la ventana Historial en esa pestaña) o 'dia:yyyy-mm-dd' (el Dashboard se abre mirando ese día ya hecho).
// El valor de 'analisis-tab': 'perfil' (Análisis en su pestaña Perfil), 'marcas' (la pantalla Mis marcas) o 'marcas:backSquat' (con ese levantamiento desplegado).

const TTL_MS = 120_000;
const pending = new Map<HandoffKey, { value: string; at: number }>();

export const handoff = {
  put(key: HandoffKey, value: string, now: number = Date.now()): void {
    pending.set(key, { value, at: now });
  },
  /** Lee sin borrar (para el estado inicial de un componente, que en desarrollo se calcula dos veces). Quien lo usa llama luego a `take` en un efecto. */
  peek(key: HandoffKey, now: number = Date.now()): string | null {
    const item = pending.get(key);
    return item && now - item.at <= TTL_MS ? item.value : null;
  },
  /** Lee y borra. null si no hay nada o ya caducó. */
  take(key: HandoffKey, now: number = Date.now()): string | null {
    const item = pending.get(key);
    pending.delete(key);
    return item && now - item.at <= TTL_MS ? item.value : null;
  },
  clear(): void {
    pending.clear();
  },
};
