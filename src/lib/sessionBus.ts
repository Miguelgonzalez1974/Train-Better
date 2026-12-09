/**
 * «Empezar» de la barra de abajo de la pestaña Sesión le dice a la lista de bloques que abra el primero: la barra y la lista viven en piezas distintas
 * y este aviso evita subir el estado de los bloques abiertos hasta la pantalla.
 */
const listeners = new Set<() => void>();

export const sessionBus = {
  /** La lista de bloques escucha: al avisar, abre el primer bloque y lo trae a la vista. */
  onStart(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  /** Avisa; devuelve cuántas listas lo han recibido. */
  start(): number {
    listeners.forEach((fn) => fn());
    return listeners.size;
  },
};
