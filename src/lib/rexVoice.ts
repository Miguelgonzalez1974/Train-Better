/** Para que Rex no encadene indicaciones: cuándo señaló algo de la pantalla y cuándo enseñó una parte de la app. Dura lo que la app abierta. */
const QUIET_MS = 60_000;
const at = { guided: 0, toured: 0 };

export const rexVoice = {
  mark(kind: keyof typeof at): void {
    at[kind] = Date.now();
  },
  recently(kind: keyof typeof at): boolean {
    return Date.now() - at[kind] < QUIET_MS;
  },
};
